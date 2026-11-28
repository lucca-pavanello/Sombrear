// Copia do motor do MIP (be-authority-ecossistema/plataforma/motor) só as peças que a Amanda reaproveita.
//   node scripts/amanda/copiar-motor.mjs              copia
//   node scripts/amanda/copiar-motor.mjs --conferir   sai 1 se a cópia estiver velha (sem o repo do MIP, só avisa)
//
// Por que cópia seletiva e não o instalar.mjs do motor (decisão de 28/11/2026, docs/amanda-em-codigo.md):
// o instalar.mjs leva o orquestrador inteiro do motor e escreve as cascas motor-entrada/motor-resposta, que
// montam o turno do jeito do Garimpo (entradaDaIA: nomes, CONVERSA RECENTE, histórico da casa...). O turno da
// Amanda é outro (memoria_cliente + nome do contato + mensagem + contexto do handoff) e fica gravado na mesma
// n8n_chat_histories que o n8n usa hoje: mudar o formato quebraria a memória das conversas que já existem.
// Os ganchos do motor (revisarResposta, ajustarBolhas, aoJuntar) não trocam o turno nem cortam antes do modelo
// (o handoff da Amanda responde sem chamar o modelo). Então a Amanda tem orquestrador próprio (_amanda/) e
// reaproveita do motor o que é genérico e já está provado no ar: o adaptador do Muse e o laço de ferramentas
// com a memória no formato do n8n_chat_histories.
//
// A cópia nunca se edita (mesmo cabeçalho do instalar.mjs). Muda lá, roda de novo.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DESTINO = resolve(REPO, 'supabase', 'functions', '_motor')
const MOTOR = process.env.MOTOR_MIP ?? join(homedir(), 'be-authority-ecossistema', 'plataforma', 'motor')
const ARQUIVOS = ['modelo.ts', 'laco.ts']
const CABECALHO = '// CÓPIA de be-authority-ecossistema/plataforma/motor (scripts/amanda/copiar-motor.mjs). NÃO EDITAR AQUI: muda lá e roda de novo.\n'
const conferir = process.argv.includes('--conferir')

if (!existsSync(MOTOR)) {
  console.log(`aviso - motor do MIP não encontrado em ${MOTOR} (MOTOR_MIP troca o caminho); cópia não conferida`)
  process.exit(0)
}
let velhos = 0
mkdirSync(DESTINO, { recursive: true })
for (const a of ARQUIVOS) {
  const texto = CABECALHO + readFileSync(join(MOTOR, a), 'utf8').replace(/\r\n/g, '\n')
  const alvo = resolve(DESTINO, a)
  const atual = existsSync(alvo) ? readFileSync(alvo, 'utf8').replace(/\r\n/g, '\n') : null
  if (atual === texto) continue
  if (conferir) { velhos++; console.error(`VELHO - supabase/functions/_motor/${a}`); continue }
  writeFileSync(alvo, texto, 'utf8')
  console.log(`✓ _motor/${a}`)
}
if (conferir) {
  if (velhos) { console.error('cópia do motor desatualizada: rodar node scripts/amanda/copiar-motor.mjs'); process.exitCode = 1 }
  else console.log(`ok - _motor igual a ${MOTOR} (${ARQUIVOS.length} arquivos)`)
}
