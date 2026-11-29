// Gera supabase/functions/_amanda/vivo/ a partir da foto do n8n (amanda/n8n-vivo/, scripts/amanda/foto-n8n.mjs).
//   node scripts/amanda/gerar-vivo.mjs              grava
//   node scripts/amanda/gerar-vivo.mjs --conferir   sai 1 se o gerado não bate com a foto
//
// Por que gerar em vez de reescrever à mão: a Amanda tem ~100 KB de código em nós Code (o handoff com as frases
// fixas, as 7 calculadoras, o roteador, o extrator do CRM) e ~60 KB de prompt. Reescrever é onde a paridade se
// perde. Aqui o código de cada nó vira uma função TS com o MESMO corpo, e quem chama (as portas da Amanda) dá o
// `$('nó')`, o `$input`, o `$getWorkflowStaticData` e o `this.helpers` que o n8n daria. Os textos (prompt da
// Secretaria, descrições das ferramentas, prompts dos sub-agentes e da leitura de mídia) saem como constantes.
// NUNCA editar os arquivos gerados: mudou o n8n → foto de novo → gerar de novo → testes.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const FOTO = resolve(REPO, 'amanda', 'n8n-vivo')
const SAIDA = resolve(REPO, 'supabase', 'functions', '_amanda', 'vivo')
const conferir = process.argv.includes('--conferir')

const wf = (nome) => JSON.parse(readFileSync(resolve(FOTO, nome + '.json'), 'utf8'))
const no = (w, nome) => {
  const n = w.nodes.find((x) => x.name === nome)
  if (!n) throw new Error(`nó não existe na foto: ${nome}`)
  return n
}

// ---- código dos nós: workflow -> nós Code usados pela versão em código ----
const CODIGO = {
  agente: [
    'code_handoff | pedido_ou_pessoa', 'Code', 'code_catalogo | detectar_id', 'code_catalogo | montar_msg',
    'code_estado | interrompida', 'code_midia_modelo | extrair', 'code_midia_modelo | escolher',
    'code_equipe_celular | etiqueta', 'code_observador | com a equipe', 'code_tipo_arquivo', 'code_achar_falhadas',
    'proximos_dias',
  ],
  'sub-roteador-de-orcamentos': ['Adapter_Input', 'code_eco_itens | originais', 'code_resolver | tecido_mais_barato', 'Code in JavaScript'],
  crm: ['code_merge | preservar_crm', 'code_score | filtro_de_lead', 'code_chatwoot | preparar', 'code_chatwoot | juntar etiquetas', 'code_aviso | quer_fechar'],
}
// as calculadoras: todo nó Code de cada uma
const CALCS = ['sub-calc-rolo', 'sub-calc-rolo-motorizado', 'sub-calc-double', 'sub-calc-romana', 'sub-calc-ph-aluminio', 'sub-calc-pv', 'sub-calc-ph-50mm', 'sub-calc-cortina']
for (const c of CALCS) CODIGO[c] = wf(c).nodes.filter((n) => n.type === 'n8n-nodes-base.code').map((n) => n.name).sort()

const chave = (w, n) => `${w}::${n}`
let codigo = `// @ts-nocheck
// GERADO por scripts/amanda/gerar-vivo.mjs a partir de amanda/n8n-vivo/. NÃO EDITAR: muda no n8n, tira foto e gera de novo.
// Cada função tem o corpo do nó Code vivo, sem mudança. O n8n roda o corpo com \`this.helpers\` e os globais
// \`$\`, \`$input\`, \`$getWorkflowStaticData\`; aqui eles chegam por parâmetro (vivo/rodar.ts monta).
// O que a foto tirou (token, telefone, grupo) aparece como <removido>, <telefone>, <grupo>: o helpers.httpRequest
// da Amanda reconhece esses envios pela URL e manda pelo canal de avisos (avisos.ts), nunca pela Uazapi da loja.

export const CODIGO = {
`
for (const [w, nomes] of Object.entries(CODIGO)) {
  const fluxo = wf(w)
  for (const n of nomes) {
    const corpo = String(no(fluxo, n).parameters.jsCode ?? '')
    codigo += `  ${JSON.stringify(chave(w, n))}: async function ($, $input, $getWorkflowStaticData, Date, console) {\n${corpo}\n  },\n`
  }
}
codigo += '}\n'

// ---- textos ----
const agente = wf('agente')
const sec = no(agente, 'Secretaria').parameters
const ferramentasVivas = agente.nodes.filter((n) => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow' && !n.disabled)
/** $fromAI('nome', `descrição`, 'tipo') de cada parâmetro da ferramenta */
function parametros(n) {
  const out = {}
  const v = n.parameters.workflowInputs?.value ?? {}
  for (const [campo, expr] of Object.entries(v)) {
    const m = String(expr).match(/\$fromAI\(\s*'([^']+)'\s*,\s*(['`])([\s\S]*?)\2\s*,\s*'([a-z]+)'\s*\)/)
    out[campo] = m ? { ia: m[1], descricao: m[3], tipo: m[4] } : { expressao: String(expr) }
  }
  return out
}
const ferramentas = ferramentasVivas.map((n) => ({
  no: n.name, workflowId: n.parameters.workflowId?.value ?? '', descricao: n.parameters.description ?? '', parametros: parametros(n),
}))
const subPrompt = (w) => {
  const n = wf(w).nodes.find((x) => x.type === '@n8n/n8n-nodes-langchain.chainLlm')
  return String(n.parameters.messages.messageValues[0].message)
}
const setValor = (w, nome, campo) => String(no(w, nome).parameters.assignments.assignments.find((a) => a.name === campo).value)
// o corpo dos nós "http_* | analisar" é uma expressão `={{ JSON.stringify({...}) }}`: avaliada aqui, no build, com
// marcadores no lugar do arquivo; a Amanda troca <MIME> e <B64> pelo arquivo de verdade (midia.ts)
const corpoJson = (w, nome) => {
  const expr = String(no(w, nome).parameters.jsonBody ?? '').replace(/^=\{\{\s*/, '').replace(/\s*\}\}\s*$/, '')
  return JSON.parse(new Function('$json', `return (${expr})`)({ mime: '<MIME>', b64: '<B64>' }))
}
const crm = wf('crm')
const agenteCrm = no(crm, 'AI Agent').parameters
const parser = no(crm, 'Structured Output Parser').parameters

const TEXTOS = {
  _leia: 'GERADO por scripts/amanda/gerar-vivo.mjs a partir de amanda/n8n-vivo/. NÃO EDITAR.',
  secretaria: { sistema: String(sec.options.systemMessage), texto: String(sec.text), memoria_janela: no(agente, 'memoria').parameters.contextWindowLength },
  modelo: no(agente, '2.5Flash1').parameters,
  ferramentas,
  subagentes: {
    sobreEmpresa: subPrompt('sub-sobre-a-sombrear'), Consultor_Ambientes: subPrompt('sub-consultor-de-ambientes'),
    Catalogo_Sombrear: subPrompt('sub-catalogo'), quebra_objecoes: subPrompt('sub-quebra-de-objecoes'),
  },
  midia: {
    imagem: corpoJson(agente, 'http_img | analisar'), documento: corpoJson(agente, 'http_doc | analisar'), video: corpoJson(agente, 'http_video | analisar'),
    setarAudio: setValor(agente, 'setarAudio', 'msg'), setarImg1: setValor(agente, 'setarImg1', 'msg'), setarDoc: setValor(agente, 'setarDoc', 'msg'),
    setarDocGrande: setValor(agente, 'setarDocGrande', 'msg'), setarDocOutro: setValor(agente, 'setarDocOutro', 'msg'),
    setarVideo: setValor(agente, 'setarVideo', 'msg'), setarVideoGrande: setValor(agente, 'setarVideoGrande', 'msg'),
    setarOutro: setValor(agente, 'setarOutro | midia_nao_suportada', 'msg'), setarTexto1: setValor(agente, 'setarTexto1', 'msg'),
  },
  turno: {
    conversa: setValor(agente, 'setarInfo4', 'msg.conversa'), memoria_cliente: setValor(agente, 'setarInfo', 'memoria_cliente'),
    concatena: setValor(agente, 'ConcatenaMsg', 'message'),
  },
  esperas: { juncao: no(agente, 'Wait').parameters.amount, entre_bolhas: no(agente, '2 segundos').parameters.amount, anti_corrida: no(agente, 'wait_midia1 | anti-corrida').parameters.amount },
  crm: { sistema: String(agenteCrm.options?.systemMessage ?? ''), texto: String(agenteCrm.text ?? ''), parser },
}
const textos = `// GERADO por scripts/amanda/gerar-vivo.mjs a partir de amanda/n8n-vivo/. NÃO EDITAR.\n` +
  `// Prompt da Secretaria, ferramentas, prompts dos sub-agentes, da leitura de mídia e do extrator do CRM, como estão no ar.\n` +
  `export const TEXTOS = ${JSON.stringify(TEXTOS, null, 1)} as const\n`

const datas = Object.fromEntries(['agente', 'crm', 'sub-roteador-de-orcamentos', ...CALCS].map((w) => [w, wf(w)._foto.atualizado_no_n8n]))
const origem = `// GERADO por scripts/amanda/gerar-vivo.mjs. De que foto saiu o código (data de atualização no n8n de cada workflow).\nexport const ORIGEM = ${JSON.stringify(datas, null, 1)} as const\n`

let velhos = 0
mkdirSync(SAIDA, { recursive: true })
for (const [arq, texto] of [['codigo.ts', codigo], ['textos.ts', textos], ['origem.ts', origem]]) {
  const alvo = resolve(SAIDA, arq)
  const atual = existsSync(alvo) ? readFileSync(alvo, 'utf8').replace(/\r\n/g, '\n') : null
  if (atual === texto) continue
  if (conferir) { velhos++; console.error(`VELHO - supabase/functions/_amanda/vivo/${arq}`); continue }
  writeFileSync(alvo, texto, 'utf8')
  console.log(`✓ _amanda/vivo/${arq} (${texto.length} bytes)`)
}
if (conferir) {
  if (velhos) { console.error('o gerado não bate com a foto: rodar node scripts/amanda/gerar-vivo.mjs'); process.exitCode = 1 }
  else console.log('ok - _amanda/vivo igual à foto')
}
