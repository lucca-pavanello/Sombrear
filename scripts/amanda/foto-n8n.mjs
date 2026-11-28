// Foto da Amanda que está NO AR no n8n, sem segredo, pra a versão em código copiar o que roda de verdade.
//   node scripts/amanda/foto-n8n.mjs              grava a foto em amanda/n8n-vivo/
//   node scripts/amanda/foto-n8n.mjs --conferir   só compara (sai 1 se o vivo mudou depois da foto)
//
// Só lê (GET). Chave do n8n: N8N_API_URL e N8N_API_KEY do .env do checkout principal (ou do ambiente).
// Mesma limpeza do foto-n8n.mjs do motor do MIP (be-authority-ecossistema/plataforma/motor/scripts):
// cabeçalho, token, JWT, telefone, ref de projeto Supabase e caminho de webhook saem. Antes de gravar,
// procura o VALOR de toda chave do .env e de ~/.secrets/*: se algum aparecer, não grava nada.
//
// Além dos ids fixos abaixo, a foto segue os subworkflows que o agente chama (ferramenta de workflow
// e Execute Workflow), um nível, pra nenhuma ferramenta da Amanda ficar de fora.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const PASTA = resolve(REPO, 'amanda', 'n8n-vivo')
const conferir = process.argv.includes('--conferir')

// ids não são segredo (memória do projeto e o próprio n8n)
const FIXOS = {
  agente: 'X4m4xyhiekL36m8h',            // Amanda | Agente principal
  crm: '4YOzsi5c4kgFebId',               // Amanda | CRM (extrator)
  supervisor: 'XTzhHWUmv0ewvhh4',        // Orçamentos | Supervisor
  'orc-rolo': 'ox3dY1ErAF7AflDS', 'orc-double': 'QdS7PySPhz7WBqOd', 'orc-romana': 'TH6C2XH4DZpVNttx',
  'orc-ph-aluminio': 'RCb4YeZImv0SBTsK', 'orc-pv': 'hQnfyByL6TxRr0lN', 'orc-ph-50': '6fhbRgLi0ocbiJFb',
  'orc-rolo-motorizado': 'EmxIkMe9qybzU20D',
}

const lerEnv = (arq) => Object.fromEntries(readFileSync(arq, 'utf8').split(/\r?\n/)
  .map(l => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]))
// o .env mora no checkout principal (o worktree não tem); sobe as pastas até achar
function acharEnv() {
  let d = REPO
  for (let i = 0; i < 6; i++) { if (existsSync(join(d, '.env'))) return join(d, '.env'); d = dirname(d) }
  return null
}
const arqEnv = acharEnv()
const env = { ...(arqEnv ? lerEnv(arqEnv) : {}), ...process.env }
const url = (env.N8N_API_URL || env.N8N_URL || '').replace(/\/$/, '')
if (!url || !env.N8N_API_KEY) { console.error('faltam N8N_API_URL e N8N_API_KEY (.env ou ambiente)'); process.exit(2) }

const valoresSecretos = new Map()
const guardar = (v, onde) => { if (v && v.length >= 12 && !/^https?:\/\/[^/]+\/?$/.test(v)) valoresSecretos.set(v, onde) }
if (arqEnv) for (const [k, v] of Object.entries(lerEnv(arqEnv))) if (!/URL$/.test(k)) guardar(v, `.env:${k}`)
const SEGREDOS = join(homedir(), '.secrets')
if (existsSync(SEGREDOS)) for (const f of readdirSync(SEGREDOS).filter(f => /SOMBREAR/i.test(f))) {
  const t = readFileSync(join(SEGREDOS, f), 'utf8')
  if (f.endsWith('.env')) for (const [k, v] of Object.entries(lerEnv(join(SEGREDOS, f)))) guardar(v, `${f}:${k}`)
  else guardar(t.trim(), f)
}

const SEGURO_NO_CABECALHO = new Set(['content-type', 'accept', 'prefer', 'x-upsert'])
const RX_PARAM_SECRETO = /\b(token|apikey|api_key|key|secret|senha|password|access_token)=([^&"'\s]+)/gi

export function limpar(valor, chave = '') {
  if (Array.isArray(valor)) return valor.map(v => limpar(v, chave))
  if (valor && typeof valor === 'object') {
    if ('name' in valor && 'value' in valor && /header/i.test(chave)) {
      return { ...valor, value: SEGURO_NO_CABECALHO.has(String(valor.name).toLowerCase()) ? valor.value : '<removido>' }
    }
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, limpar(v, k === 'parameters' ? chave : k)]))
  }
  if (typeof valor === 'string') {
    return valor.replace(RX_PARAM_SECRETO, '$1=<removido>')
      .replace(/Bearer\s+[A-Za-z0-9._-]{16,}/g, 'Bearer <removido>')
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '<removido>')
      .replace(/\b(token|apikey|api_key|secret|senha|password)(['"]?\s*[:=]\s*)(['"`])[^'"`]{8,}\3/gi, '$1$2$3<removido>$3')
      .replace(/\+?55\s?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}(@[a-z.]+)?/g, '<telefone>')
      .replace(/(["'])\+?\d{10,15}\1/g, '$1<telefone>$1')
      .replace(/\b\d{12,20}-?\d*@g\.us\b/g, '<grupo>@g.us')
      .replace(/\b[a-z]{20}\.supabase\.co\b/g, '<projeto>.supabase.co')
      .replace(/\b([a-z0-9]+(?:-[a-z0-9]+)*)-[0-9a-f]{24}\b/g, '$1-<segredo>')
  }
  return valor
}

function foto(wf) {
  return {
    _foto: { de: 'n8n sombrear', id: wf.id, nome: wf.name, ativo: wf.active, atualizado_no_n8n: wf.updatedAt },
    nodes: wf.nodes.map(n => limpar({
      name: n.name, type: n.type, typeVersion: n.typeVersion,
      parameters: n.type === 'n8n-nodes-base.webhook' ? { ...n.parameters, path: '<caminho secreto>' } : (n.parameters ?? {}),
      ...(n.alwaysOutputData ? { alwaysOutputData: true } : {}), ...(n.onError ? { onError: n.onError } : {}),
      ...(n.disabled ? { disabled: true } : {}), ...(n.notes ? { notes: n.notes } : {}),
      ...(n.credentials ? { credentials: Object.fromEntries(Object.entries(n.credentials).map(([k, c]) => [k, { name: c.name }])) } : {}),
    })).sort((a, b) => a.name.localeCompare(b.name)),
    connections: wf.connections,
  }
}

async function baixar(id) {
  const r = await fetch(`${url}/api/v1/workflows/${id}`, { headers: { 'X-N8N-API-KEY': env.N8N_API_KEY } })
  if (!r.ok) throw new Error(`${id}: n8n respondeu ${r.status}`)
  return r.json()
}

/** ids de subworkflow citados pelos nós (toolWorkflow, executeWorkflow), no formato novo ({value}) ou antigo (string) */
function subworkflows(wf) {
  const ids = new Map()
  for (const n of wf.nodes) {
    if (!/toolWorkflow|executeWorkflow/i.test(n.type) || n.disabled) continue
    const w = n.parameters?.workflowId
    const id = typeof w === 'string' ? w : w?.value
    if (id && /^[A-Za-z0-9]{16}$/.test(id)) ids.set(id, n.name)
  }
  return ids
}

const slug = (nome) => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

mkdirSync(PASTA, { recursive: true })
const alvo = new Map(Object.entries(FIXOS).map(([n, id]) => [id, n]))
const baixados = new Map()
for (const [id] of alvo) baixados.set(id, await baixar(id))
// segue as chamadas a partir do agente e do CRM (o roteador chama as "Amanda | Calc *"), até 3 níveis
let fronteira = [FIXOS.agente, FIXOS.crm]
for (let nivel = 0; nivel < 3 && fronteira.length; nivel++) {
  const prox = []
  for (const pai of fronteira) for (const [id] of subworkflows(baixados.get(pai))) {
    if (alvo.has(id)) continue
    const wf = await baixar(id)
    alvo.set(id, 'sub-' + slug(wf.name.replace(/^Amanda \| /, '')))
    baixados.set(id, wf)
    prox.push(id)
  }
  fronteira = prox
}

let mudou = false
const indice = []
for (const [id, nome] of alvo) {
  const wf = baixados.get(id)
  let texto = JSON.stringify(foto(wf), null, 1) + '\n'
  for (const v of valoresSecretos.keys()) if (/^[a-z]{20}$/.test(v)) texto = texto.split(v).join('<projeto>')
  const vazou = [...valoresSecretos].filter(([v]) => texto.includes(v)).map(([, onde]) => onde)
  if (vazou.length) { console.error(`${nome}: a foto ainda tem o valor de ${vazou.join(', ')}; nada gravado. Ensinar o limpar().`); process.exit(1) }
  indice.push({ arquivo: `${nome}.json`, id, nome: wf.name, ativo: wf.active, nodes: wf.nodes.length })
  const destino = resolve(PASTA, `${nome}.json`)
  const antes = existsSync(destino) ? readFileSync(destino, 'utf8').replace(/\r\n/g, '\n') : ''
  const semData = (t) => t.replace(/"atualizado_no_n8n": "[^"]*"/, '')
  if (semData(antes) === semData(texto)) { console.log(`ok - ${nome}: vivo igual à foto`); continue }
  mudou = true
  if (conferir) { console.error(`MUDOU - ${nome}: o vivo não bate com amanda/n8n-vivo/${nome}.json`); continue }
  writeFileSync(destino, texto, 'utf8')
  console.log(`✓ ${nome}.json (${wf.nodes.length} nós)`)
}
if (!conferir) writeFileSync(resolve(PASTA, 'indice.json'), JSON.stringify(indice, null, 1) + '\n', 'utf8')
if (conferir && mudou) process.exitCode = 1
