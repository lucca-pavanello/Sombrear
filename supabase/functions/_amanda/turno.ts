// O que a Secretaria recebe, montado como os nós Set do n8n montam. Cada função diz de qual nó veio; o teste
// `amanda-paridade.test.ts` avalia a expressão do nó vivo (da foto) e esta função lado a lado.
import { TEXTOS } from './vivo/textos.ts'
import type { Json } from './rodar.ts'
import type { CorpoWebhook } from './tipos.ts'

/** os campos do "setarInfo4" (tirando msg.conversa, que é `conversaComCitacao`) */
export type Si4 = {
  conversa: string; id_conta: number; nomeLead: string; id_conversa: number; id_Lead: number; inbox_id: number
  identicacaoLead: string; numberLead: string; media: string; urlMedia: string; timestamp: number
}

const num = (v: unknown) => (v === undefined || v === null || v === '' ? (v as unknown as number) : Number(v))

/** "setarInfo4": os campos da mensagem do webhook */
export function camposDaMensagem(body: CorpoWebhook, conversa: string): Si4 {
  const att = ((body.attachments || [])[0] || {}) as Json
  return {
    conversa,
    id_conta: num(body.account?.id),
    nomeLead: body.sender?.name === undefined || body.sender?.name === null ? body.sender?.name : String(body.sender?.name),
    id_conversa: num(body.conversation?.id),
    id_Lead: num(body.sender?.id),
    inbox_id: num(body.conversation?.inbox_id),
    identicacaoLead: String(body.sender?.phone_number || '').replace('+', '') + '@s.whatsapp.net',
    numberLead: body.sender?.phone_number === undefined || body.sender?.phone_number === null ? body.sender?.phone_number : String(body.sender?.phone_number),
    media: att.file_type === undefined ? (undefined as unknown as string) : String(att.file_type),
    urlMedia: att.data_url === undefined ? (undefined as unknown as string) : String(att.data_url),
    timestamp: num(body.conversation?.timestamp),
  }
}

/** "if_tem_citacao": só busca as mensagens quando o primeiro item de conversation.messages cita outra */
export function temCitacao(body: CorpoWebhook): boolean {
  const v = (((((body || {}).conversation || {}).messages || [])[0] || {}).content_attributes || {}).in_reply_to
  return v !== undefined && v !== null
}

/**
 * "setarInfo4" msg.conversa: o texto, com o prefixo da mensagem citada. `buscada` é a resposta do
 * "http_citada | buscar_mensagens" (null quando o nó não rodou ou falhou).
 */
export function conversaComCitacao(body: CorpoWebhook, buscada: Json | null): string {
  const m = body || {}
  const txt = m.content || ''
  const id = (m.content_attributes || {}).in_reply_to
  if (!id) return txt
  let cit = '[o cliente respondeu citando uma mensagem anterior] '
  try {
    if (!buscada) throw new Error('sem busca')
    const r = buscada as Json
    const lista = Array.isArray(r.payload) ? r.payload as Json[] : (Array.isArray(r.data) ? r.data as Json[] : [])
    const alvo = lista.find((x) => Number(x.id) === Number(id))
    if (alvo && alvo.content) {
      const quem = Number(alvo.message_type) === 1 ? 'SUA (da Stella)' : 'DELE MESMO'
      cit = '[o cliente respondeu CITANDO esta mensagem anterior ' + quem + ': "' + String(alvo.content).slice(0, 300) + '"] '
    }
  } catch { /* igual ao nó: sem a mensagem, o prefixo genérico */ }
  return cit + txt
}

/** "setarInfo" memoria_cliente: o que o CRM sabe do cliente (`lead` = a linha do "PuxarNumeroLead", ou null) */
export function memoriaCliente(lead: Json | null): string {
  // deno-lint-ignore no-explicit-any
  const c = lead as any
  if (!c || !c.whatsapp) return 'CLIENTE NOVO: primeira conversa registrada. Nao mencione atendimentos anteriores.'
  const p: string[] = []
  if (c.nome) p.push('Nome: ' + c.nome)
  const hist = String(c.status_lead || '').toLowerCase() === 'historico'
  if (hist) p.push('JA E CLIENTE/CONTATO CONHECIDO DA LOJA (atendimento anterior pelo WhatsApp da loja)')
  if (c.modelo_interesse) p.push('Ja demonstrou interesse em: ' + c.modelo_interesse)
  if (c.ambiente) p.push('Ambiente citado antes: ' + c.ambiente)
  if (c.tecido_cor) p.push('Tecido/cor citado antes: ' + c.tecido_cor)
  if (c.medidas_coletadas) p.push('Medidas ja informadas: ' + c.medidas_coletadas)
  if (c.ultimo_valor_cotado) p.push('Ultimo valor cotado: R$ ' + c.ultimo_valor_cotado)
  if (c.cidade) p.push('Cidade: ' + c.cidade)
  if (c.timestamp_ultima_msg) p.push('Ultima conversa em: ' + String(c.timestamp_ultima_msg).slice(0, 10).split('-').reverse().join('/'))
  if (c.resumo_conversa) p.push('Resumo do atendimento anterior: ' + String(c.resumo_conversa).slice(0, 700))
  return 'MEMORIA DESTE CLIENTE (uso interno — nao repita perguntas ja respondidas aqui):\n- ' + p.join('\n- ')
}

/**
 * "ConcatenaMsg": as mensagens da rajada, uma por linha, com o aviso de interrupção na frente quando a resposta
 * anterior foi cortada (`interrompida` = o JSON {e, r} que o "code_estado | interrompida" gravou).
 */
export function juntarRajada(mensagens: string[], interrompida: string | null): string {
  const base = mensagens.join('\n')
  const it = interrompida
  if (!it) return base
  try {
    const o = JSON.parse(it)
    return '[INTERRUPÇÃO: você estava enviando uma resposta em blocos e o cliente mandou mensagem nova antes de terminar. Já enviado: «' + o.e + '». Faltava enviar: «' + o.r + '».] ' + base
  } catch { return base }
}

/** o `text` da Secretaria, montado do modelo vivo (TEXTOS.secretaria.texto) com as 4 expressões dele */
export function textoDaSecretaria(o: { memoria_cliente: string; nomeLead: string | null | undefined; msgLead: string; contexto_ia?: string | null }): string {
  const valores: Record<string, string> = {
    "$('setarInfo').item.json.memoria_cliente": o.memoria_cliente,
    "String($('setarInfo4').first().json.msg.nomeLead || '').trim() || '(sem nome)'": String(o.nomeLead || '').trim() || '(sem nome)',
    "$('setarInfo').item.json.msgLead": o.msgLead,
    "$('code_handoff | pedido_ou_pessoa').first().json.contexto_ia || ''": o.contexto_ia || '',
  }
  return trocarExpressoes(TEXTOS.secretaria.texto, valores, 'texto da Secretaria')
}

const DIAS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/**
 * O fuso do n8n da Sombrear (GENERIC_TIMEZONE) é -05:00, não o de São Paulo: o `{{ $now }}` do prompt do analista
 * do CRM saiu "2026-11-28T10:15:40.903-05:00" numa execução das 12h15 de Brasília (lido em 28/11/2026). Igual ao
 * vivo, mesmo com cara de erro: o `$now` sem setZone sai 2 h atrás do horário da loja.
 */
export const FUSO_N8N_HORAS = -5
/** partes da data num fuso fixo (São Paulo = -3, sem horário de verão desde 2019) */
function noFuso(agora: Date, horas: number) {
  const sp = new Date(agora.getTime() + horas * 3600 * 1000)
  const p2 = (n: number) => String(n).padStart(2, '0')
  return {
    dia: DIAS_EN[sp.getUTCDay()], dd: p2(sp.getUTCDate()), mm: p2(sp.getUTCMonth() + 1), aaaa: String(sp.getUTCFullYear()),
    hh: p2(sp.getUTCHours()), mi: p2(sp.getUTCMinutes()), ss: p2(sp.getUTCSeconds()), ms: String(sp.getUTCMilliseconds()).padStart(3, '0'),
  }
}
const emSaoPaulo = (agora: Date) => noFuso(agora, -3)
/** `$now` do n8n impresso (DateTime.toString do Luxon no fuso do n8n, FUSO_N8N_HORAS) */
export function agoraIso(agora: Date): string {
  const d = noFuso(agora, FUSO_N8N_HORAS)
  const h = Math.abs(FUSO_N8N_HORAS)
  return `${d.aaaa}-${d.mm}-${d.dd}T${d.hh}:${d.mi}:${d.ss}.${d.ms}${FUSO_N8N_HORAS < 0 ? '-' : '+'}${String(h).padStart(2, '0')}:00`
}

/**
 * Os prompts com expressão do n8n: o da Secretaria tem a data por extenso, o do sobreEmpresa e o do analista do CRM
 * têm `{{ $now }}`. Texto que não começa com `=` vai literal, como no n8n. Expressão que este código não conhece
 * lança: o n8n mudou o prompt e a paridade tem que ser refeita.
 */
export function renderizar(t: string, agora: Date, onde: string): string {
  if (!t.startsWith('=')) return t
  const d = emSaoPaulo(agora)
  return trocarExpressoes(t, {
    "$now.setZone('America/Sao_Paulo').toFormat(\"cccc, dd/LL/yyyy HH:mm\")": `${d.dia}, ${d.dd}/${d.mm}/${d.aaaa} ${d.hh}:${d.mi}`,
    '$now': agoraIso(agora),
  }, onde)
}

function trocarExpressoes(modelo: string, valores: Record<string, string>, onde: string): string {
  const t = modelo.replace(/^=/, '')
  return t.replace(/\{\{\s*([\s\S]*?)\s*\}\}/g, (_, e: string) => {
    if (!(e in valores)) throw new Error(`${onde}: expressão do n8n que a Amanda em código não conhece: {{ ${e} }}`)
    return valores[e]
  })
}

export const sistemaDaSecretaria = (agora: Date) => renderizar(TEXTOS.secretaria.sistema, agora, 'prompt da Secretaria')
