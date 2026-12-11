/**
 * As três ações da aba Conversas sobre o Chatwoot da Sombrear (conta 1, caixa 5). O Chatwoot e
 * o banco chegam injetados (`Deps`), como em registrar-ligacao: dá para testar a ordem dos
 * passos sem rede. Adaptado de `crm-conversas/index.ts` do CRM da MIP.
 *
 * A ordem do envio importa ("se a pessoa responder, a IA para"):
 *  1. a conversa tem de ser da caixa do WhatsApp da loja;
 *  2. ela ganha a etiqueta `humano` ANTES de a mensagem sair. Sem conseguir pausar, não envia;
 *  3. a mensagem vai pela conversa do Chatwoot, carimbada com quem mandou;
 *  4. só com id ela conta como enviada e vai pro espelho (o webhook confirma depois).
 */
import { notaInterna, type Pedir } from '../registrar-ligacao/chatwoot.ts'
import { mapearMensagem, type EstadoConversa, type LinhaMensagem, type MensagemChatwoot } from '../mensagens-chatwoot/mapear.ts'
import { comIA, etiquetasDaResposta, HUMANO, type Pedido } from './pedido.ts'
import { carimboDoModelo, lerModelos, type Modelo, modeloParaEnviar, parametrosDoModelo, preencher, validarParametros } from './modelos.ts'

/** uma caixa do WhatsApp da loja (tabela caixas_whatsapp) */
export type Caixa = { canal: 'uazapi' | 'meta'; ativa: boolean }

/** o Chatwoot com um token: JSON (`pedir`) e multipart (`enviarFormulario`, anexo) */
export type Envio = {
  pedir: Pedir
  enviarFormulario: (caminho: string, form: FormData) => Promise<any>
}

/**
 * Quem pode mandar mensagem (conversas_remetentes). Por enquanto só a Thaís e a Stella.
 *
 * O nome que o cliente vê depende da caixa:
 *  · Uazapi (hoje): a integração assina sozinha com o usuário do Chatwoot que postou. Com o token da
 *    integração saía "*Lucca*"; por isso aqui a mensagem sai com o token PESSOAL dela (`envio`).
 *  · Meta (destino): ninguém assina. O dash escreve `*<assinatura>*` na primeira linha e manda com o
 *    token da integração; não precisa de token pessoal.
 */
export type Remetente = { assinatura: string; envio: Envio | null }

/** quem chama; `remetente` null = vê a aba mas não manda mensagem */
export type Quem = { id: string; nome: string; remetente: Remetente | null }

export type Deps = {
  /** fetch JSON do Chatwoot com o token da integração (ler, etiquetas, status, nota); lança em resposta que não é 2xx */
  pedir: Pedir
  /** o mesmo, em multipart, com o token da integração (anexo na caixa da Meta) */
  enviarFormulario: Envio['enviarFormulario']
  /** grava a mensagem enviada em mensagens_sombrear; falha aqui não desfaz o envio */
  espelharMensagem: (linha: LinhaMensagem) => Promise<void>
  /** grava aberta/encerrada e etiquetas em conversas_estado */
  espelharEstado: (estado: EstadoConversa) => Promise<void>
  /** as caixas que a aba atende, por id da caixa no Chatwoot (caixas_whatsapp) */
  caixas: () => Promise<Map<number, Caixa>>
  /** as conversas que o espelho diz ter a etiqueta (conversas_estado), abertas ou encerradas */
  conversasComEtiqueta: (nome: string) => Promise<number[]>
  /** apaga a linha do catálogo (etiquetas_conversas) */
  tirarDoCatalogo: (nome: string) => Promise<void>
}

export type Resultado = { status: number; corpo: Record<string, unknown> }

const falha = (status: number, erro: string, codigo: string): Resultado => ({ status, corpo: { ok: false, erro, codigo } })
const certo = (corpo: Record<string, unknown>): Resultado => ({ status: 200, corpo: { ok: true, ...corpo } })
const avisar = (onde: string, e: unknown) => console.error(`[conversas] ${onde}:`, e instanceof Error ? e.message : e)

type Conversa = {
  id: number; status: string; telefone: string | null; inbox: number
  caixa: Caixa
  /** Meta com a janela de 24 h fechada: só modelo sai. Quem calcula é o Chatwoot (`can_reply`). */
  janelaFechada: boolean
  /** o agente do Chatwoot que atende (meta.assignee); null = ninguém */
  atendente: number | null
}

/** a conversa, só se for de uma caixa do WhatsApp da loja; a caixa nunca vem do navegador */
async function conversaDaLoja(d: Deps, id: number): Promise<Conversa | null> {
  const c = await d.pedir('GET', `/conversations/${id}`).catch(() => null)
  const inbox = Number(c?.inbox_id)
  const caixa = c?.id ? (await d.caixas()).get(inbox) : undefined
  if (!caixa) return null
  return {
    id: Number(c.id), status: String(c.status ?? 'open'), telefone: c.meta?.sender?.phone_number ?? null, inbox, caixa,
    janelaFechada: caixa.canal === 'meta' && c.can_reply === false,
    atendente: idDoAgente(c.meta?.assignee),
  }
}

const idDoAgente = (a: unknown) => { const n = Number((a as { id?: unknown } | null)?.id); return Number.isInteger(n) && n > 0 ? n : null }

/** os modelos aprovados que o Chatwoot sincronizou na caixa; null = não conseguiu ler */
async function modelosDaCaixa(d: Deps, inbox: number): Promise<Modelo[] | null> {
  try {
    const r = await d.pedir('GET', `/inboxes/${inbox}`)
    return lerModelos(r?.message_templates)
  } catch (e) {
    avisar('modelos da caixa', e)
    return null
  }
}

/** o que impede de mandar nesta conversa, conferido antes de pausar a IA (mensagem que não sai não cala a IA) */
function bloqueio(c: Conversa, modelo: boolean): Resultado | null {
  if (!c.caixa.ativa) return falha(409, 'Esta conversa é de um número que não envia mais. Responda na conversa atual.', 'so_leitura')
  if (modelo && c.caixa.canal !== 'meta') return falha(409, 'Modelo só sai pelo número oficial (Meta).', 'modelo_so_oficial')
  if (!modelo && c.janelaFechada) {
    return falha(409, 'Passou 24 h da última mensagem do cliente: o WhatsApp só aceita modelo aprovado. Quando ele escrever de novo, o envio volta.', 'janela_fechada')
  }
  return null
}

/** liga ou pausa a IA (a `humano`), lendo e regravando a lista inteira; null = não conseguiu */
async function mudarIA(d: Deps, conversa: number, ligada: boolean): Promise<string[] | null> {
  try {
    const hoje = etiquetasDaResposta(await d.pedir('GET', `/conversations/${conversa}/labels`))
    if (!hoje) return null
    const { lista, mudou } = comIA(hoje, ligada)
    if (!mudou) return lista
    const gravada = etiquetasDaResposta(await d.pedir('POST', `/conversations/${conversa}/labels`, { labels: lista }))
    // confere o que o Chatwoot gravou: a `humano` tem de estar (pausada) ou não estar (ligada)
    if (!gravada || gravada.includes(HUMANO) === ligada) return null
    return gravada
  } catch (e) {
    avisar('etiquetas', e)
    return null
  }
}

async function mudarStatus(d: Deps, conversa: number, status: 'open' | 'resolved'): Promise<boolean> {
  try {
    const r = await d.pedir('POST', `/conversations/${conversa}/toggle_status`, { status })
    const atual = r?.payload?.current_status
    return atual == null || atual === status
  } catch (e) {
    avisar(`status ${status}`, e)
    return false
  }
}

/**
 * Põe ou tira UMA etiqueta da equipe, lendo e regravando a lista inteira (o POST .../labels
 * substitui tudo): a `humano` e as da Amanda passam intactas. Confere o que o Chatwoot gravou.
 */
async function mudarEtiqueta(d: Deps, conversa: number, nome: string, por: boolean): Promise<string[] | null> {
  try {
    const hoje = etiquetasDaResposta(await d.pedir('GET', `/conversations/${conversa}/labels`))
    if (!hoje) return null
    if (hoje.includes(nome) === por) return hoje
    const lista = por ? [...hoje, nome] : hoje.filter(e => e !== nome)
    const gravada = etiquetasDaResposta(await d.pedir('POST', `/conversations/${conversa}/labels`, { labels: lista }))
    if (!gravada || gravada.includes(nome) !== por) return null
    return gravada
  } catch (e) {
    avisar(`etiqueta ${nome}`, e)
    return null
  }
}

const estado = (d: Deps, e: EstadoConversa) => d.espelharEstado(e).catch(x => avisar('espelho do estado', x))

export async function enviar(d: Deps, quem: Quem, p: Extract<Pedido, { acao: 'enviar' | 'enviar_modelo' }>, arquivo: File | null): Promise<Resultado> {
  // antes de tudo: quem não manda mensagem não pode nem pausar a IA por tabela
  const rem = quem.remetente
  if (!rem) return falha(403, 'Por enquanto só a Thaís e a Stella mandam mensagem por aqui.', 'so_atendentes')
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  const barrado = bloqueio(conversa, p.acao === 'enviar_modelo')
  if (barrado) return barrado

  // como o nome dela chega ao cliente (ver Remetente)
  const meta = conversa.caixa.canal === 'meta'
  if (!meta && !rem.envio) {
    return falha(409, 'Seu usuário do Chatwoot ainda não está ligado ao dash, então a mensagem sairia com o nome errado. Fale com o Lucca.', 'sem_token')
  }
  const envio: Envio = meta ? { pedir: d.pedir, enviarFormulario: d.enviarFormulario } : rem.envio!
  const assinar = (t: string | null) => (meta ? `*${rem.assinatura}*${t ? `\n${t}` : ''}` : t)

  // modelo: confere na lista aprovada ANTES de pausar a IA; o texto preenchido vai pro histórico
  let modelo: { content: string; template_params: unknown; carimbo: Record<string, string> } | null = null
  if (p.acao === 'enviar_modelo') {
    const lista = await modelosDaCaixa(d, conversa.inbox)
    if (!lista) return falha(502, 'Não consegui conferir o modelo agora. Tente de novo.', 'meta')
    const m = modeloParaEnviar(lista, p.nome, p.idioma)
    if (typeof m === 'string') return falha(409, m, 'modelo')
    const valores = validarParametros(m, p.parametros)
    if (typeof valores === 'string') return falha(400, valores, 'modelo')
    modelo = { content: preencher(m, valores), template_params: parametrosDoModelo(m, valores), carimbo: carimboDoModelo(m) }
  }

  // 1) pausar a IA
  const etiquetas = await mudarIA(d, conversa.id, false)
  if (!etiquetas) return falha(502, 'Não consegui pausar a IA nesta conversa, então nada foi enviado. Tente de novo.', 'pausa')

  // 2) a encerrada reabre antes (senão a resposta do cliente abre outra conversa)
  if (conversa.status === 'resolved') await mudarStatus(d, conversa.id, 'open')
  await estado(d, { conversa_id: conversa.id, status: 'open', etiquetas })

  // 3) enviar pela conversa, carimbada com quem mandou (o mapear.ts lê este carimbo)
  const carimbo: Record<string, string> = { autor: 'equipe', autor_nome: quem.nome, user_id: quem.id, origem: 'dash', ...(modelo?.carimbo ?? {}) }
  // modelo aprovado sai como foi aprovado (a Meta recusa texto mudado); o resto leva o nome na Meta
  const texto = modelo ? modelo.content : p.acao === 'enviar' ? assinar(p.texto) : null
  let r: any
  try {
    if (arquivo && p.acao === 'enviar') {
      const form = new FormData()
      form.append('message_type', 'outgoing')
      form.append('private', 'false')
      if (texto) form.append('content', texto)
      for (const [k, v] of Object.entries(carimbo)) form.append(`content_attributes[${k}]`, v)
      form.append('attachments[]', arquivo, arquivo.name || 'arquivo')
      r = await envio.enviarFormulario(`/conversations/${conversa.id}/messages`, form)
    } else {
      r = await envio.pedir('POST', `/conversations/${conversa.id}/messages`, {
        content: texto, message_type: 'outgoing', private: false, content_attributes: carimbo,
        ...(modelo ? { template_params: modelo.template_params } : {}),
      })
    }
  } catch (e) {
    avisar('envio', e)
    r = null
  }
  const id = Number(r?.id)
  if (!Number.isInteger(id) || id <= 0) {
    return falha(502, 'A mensagem não saiu. A IA ficou pausada nesta conversa; tente de novo.', 'envio')
  }

  // 4) o espelho, já com quem mandou; o webhook regrava depois com o status de entrega
  const linha = mapearMensagem({
    ...(r as MensagemChatwoot), conversation_id: conversa.id, inbox_id: conversa.inbox,
    content_attributes: { ...((r as MensagemChatwoot).content_attributes ?? {}), ...carimbo },
  }, conversa.telefone)
  if (linha) {
    await d.espelharMensagem({ ...linha, status_entrega: linha.status_entrega ?? 'sent' }).catch(x => avisar('espelho da mensagem', x))
  }
  console.log(`[conversas] conversa ${conversa.id}: mensagem ${id} por ${quem.id}`)
  return certo({ mensagem_id: id, etiquetas })
}

/** os modelos que a tela oferece; fora da Meta a lista é vazia (a Uazapi não usa modelo) */
export async function modelos(d: Deps, p: Extract<Pedido, { acao: 'modelos' }>): Promise<Resultado> {
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  if (conversa.caixa.canal !== 'meta') return certo({ modelos: [], janela_fechada: false })
  const lista = await modelosDaCaixa(d, conversa.inbox)
  if (!lista) return falha(502, 'Não consegui ler os modelos agora. Tente de novo.', 'meta')
  return certo({ modelos: lista, janela_fechada: conversa.janelaFechada })
}

export async function ia(d: Deps, p: Extract<Pedido, { acao: 'ia' }>): Promise<Resultado> {
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  const etiquetas = await mudarIA(d, conversa.id, p.ligada)
  if (!etiquetas) return falha(502, p.ligada ? 'Não consegui ligar a IA agora. Tente de novo.' : 'Não consegui pausar a IA agora. Tente de novo.', 'etiquetas')
  await estado(d, { conversa_id: conversa.id, status: conversa.status, etiquetas })
  return certo({ etiquetas })
}

/**
 * Encerrar: a IA religa (quem voltar a escrever é demanda nova, a Amanda atende), fica uma nota
 * interna de quem encerrou e a conversa vai para resolvida no Chatwoot.
 */
export async function encerrar(d: Deps, quem: Quem, p: Extract<Pedido, { acao: 'encerrar' }>): Promise<Resultado> {
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  if (conversa.status === 'resolved') return certo({ ja_encerrada: true })

  // 1) a IA religada antes de resolver: sem isso, quem voltar a escrever ficaria sem resposta
  const etiquetas = await mudarIA(d, conversa.id, true)
  if (!etiquetas) return falha(502, 'Não consegui religar a IA nesta conversa, então ela não foi encerrada. Tente de novo.', 'etiquetas')

  // 2) nota interna antes de resolver (nota em conversa resolvida pode reabrir no Chatwoot)
  await notaInterna(d.pedir, conversa.id, `Conversa encerrada por ${quem.nome} pelo dash.`).catch(x => avisar('nota do encerramento', x))

  // 3) resolvida no Chatwoot e no espelho
  if (!(await mudarStatus(d, conversa.id, 'resolved'))) {
    await estado(d, { conversa_id: conversa.id, status: conversa.status, etiquetas })
    return falha(502, 'A IA foi religada, mas o Chatwoot não encerrou a conversa. Tente de novo.', 'status')
  }
  await estado(d, { conversa_id: conversa.id, status: 'resolved', etiquetas })
  console.log(`[conversas] conversa ${conversa.id}: encerrada por ${quem.id}`)
  return certo({ etiquetas })
}

/** põe ou tira uma etiqueta da conversa (a tela manda uma por vez, como o WhatsApp Business) */
export async function etiquetar(d: Deps, p: Extract<Pedido, { acao: 'etiquetas' }>): Promise<Resultado> {
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  const etiquetas = await mudarEtiqueta(d, conversa.id, p.nome, p.por)
  if (!etiquetas) return falha(502, p.por ? 'Não consegui pôr a etiqueta agora. Tente de novo.' : 'Não consegui tirar a etiqueta agora. Tente de novo.', 'etiquetas')
  await estado(d, { conversa_id: conversa.id, status: conversa.status, etiquetas })
  return certo({ etiquetas })
}

/**
 * Apagar a etiqueta: sai de cada conversa que tem (pelo espelho) e, só se todas deram certo, do
 * catálogo. Se alguma falhar, o catálogo fica e a pessoa tenta de novo (as que saíram não voltam).
 */
export async function apagarEtiqueta(d: Deps, p: Extract<Pedido, { acao: 'apagar_etiqueta' }>): Promise<Resultado> {
  const ids = await d.conversasComEtiqueta(p.nome)
  let falharam = 0
  for (const id of ids) {
    const conversa = await conversaDaLoja(d, id)
    // conversa que não é mais da loja (ou sumiu do Chatwoot): fica como está
    if (!conversa) continue
    const etiquetas = await mudarEtiqueta(d, conversa.id, p.nome, false)
    if (!etiquetas) { falharam++; continue }
    await estado(d, { conversa_id: conversa.id, status: conversa.status, etiquetas })
  }
  if (falharam) {
    return falha(502, `Não consegui tirar a etiqueta de ${falharam} ${falharam === 1 ? 'conversa' : 'conversas'}. Tente apagar de novo.`, 'etiquetas')
  }
  try {
    await d.tirarDoCatalogo(p.nome)
  } catch (e) {
    avisar('catálogo de etiquetas', e)
    return falha(502, 'A etiqueta saiu das conversas, mas não do catálogo. Tente de novo.', 'catalogo')
  }
  console.log(`[conversas] etiqueta ${p.nome} apagada de ${ids.length} conversas`)
  return certo({ conversas: ids.length })
}

// ── quem atende ──────────────────────────────────────────────────────────────

/**
 * Um agente do Chatwoot; `membro` = está numa caixa da loja (só esses aparecem para escolher).
 * `email` deixa a tela achar "Minhas" pela conta de quem está logado.
 */
export type Agente = { id: number; nome: string; email: string | null; membro: boolean }

/** os membros mudam raramente: 5 min de cache por instância da function */
const VALIDADE_MEMBROS = 5 * 60_000
let cacheMembros: { em: number; porCaixa: Map<number, Agente[]> } | null = null
/** só para os testes: cada um começa sem cache */
export const esquecerAgentes = () => { cacheMembros = null }

const agenteDe = (a: any, membro: boolean): Agente | null => {
  const id = idDoAgente(a)
  const nome = String(a?.available_name || a?.name || '').trim()
  const email = typeof a?.email === 'string' && a.email.includes('@') ? a.email.trim().toLowerCase() : null
  return id && nome ? { id, nome, email, membro } : null
}

/** os membros de cada caixa da loja (GET /inbox_members/:caixa); null = não conseguiu ler e não há cache */
async function membrosPorCaixa(d: Deps, agora: number): Promise<Map<number, Agente[]> | null> {
  if (cacheMembros && agora - cacheMembros.em < VALIDADE_MEMBROS) return cacheMembros.porCaixa
  try {
    const porCaixa = new Map<number, Agente[]>()
    for (const inbox of (await d.caixas()).keys()) {
      const r = await d.pedir('GET', `/inbox_members/${inbox}`)
      porCaixa.set(inbox, (Array.isArray(r?.payload) ? r.payload : []).map((a: unknown) => agenteDe(a, true)).filter(Boolean) as Agente[])
    }
    cacheMembros = { em: agora, porCaixa }
    return porCaixa
  } catch (e) {
    avisar('membros das caixas', e)
    // melhor a lista de alguns minutos atrás do que nenhuma
    return cacheMembros?.porCaixa ?? null
  }
}

/** a lista do Chatwoot vem de 25 em 25; o teto protege de um laço sem fim */
const POR_PAGINA = 25
const TETO_PAGINAS = 20

/**
 * Os agentes das caixas da loja e quem atende cada conversa ABERTA (só as atribuídas, que são
 * poucas). `atribuidas` null = não deu para ler agora; a tela segue sem o nome na lista.
 */
export async function agentes(d: Deps, agora = Date.now()): Promise<Resultado> {
  const porCaixa = await membrosPorCaixa(d, agora)
  if (!porCaixa) return falha(502, 'Não consegui ler os atendentes agora. Tente de novo.', 'agentes')
  const lista = new Map<number, Agente>()
  for (const membros of porCaixa.values()) for (const a of membros) lista.set(a.id, a)

  let atribuidas: Record<string, number> | null = {}
  try {
    for (const inbox of porCaixa.keys()) {
      for (let pagina = 1; pagina <= TETO_PAGINAS; pagina++) {
        const r = await d.pedir('GET', `/conversations?inbox_id=${inbox}&status=open&assignee_type=assigned&page=${pagina}`)
        const conversas: any[] = Array.isArray(r?.data?.payload) ? r.data.payload : []
        for (const c of conversas) {
          const a = agenteDe(c?.meta?.assignee, false)
          if (!a || !idDoAgente(c)) continue
          atribuidas[String(c.id)] = a.id
          // quem atende mas não é da caixa (ex.: o admin) aparece com o nome, sem ir para a escolha
          if (!lista.has(a.id)) lista.set(a.id, a)
        }
        if (conversas.length < POR_PAGINA) break
      }
    }
  } catch (e) {
    avisar('conversas atribuídas', e)
    atribuidas = null
  }
  const agentesOrdenados = [...lista.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return certo({ agentes: agentesOrdenados, atribuidas })
}

/**
 * Passa a conversa para um agente da caixa dela (ou para ninguém). Confere relendo a conversa:
 * a resposta do POST .../assignments muda de forma entre versões do Chatwoot.
 */
export async function atribuir(d: Deps, quem: Quem, p: Extract<Pedido, { acao: 'atribuir' }>, agora = Date.now()): Promise<Resultado> {
  const conversa = await conversaDaLoja(d, p.conversa_id)
  if (!conversa) return falha(404, 'Não achei essa conversa.', 'conversa')
  if (p.agente_id !== null) {
    const membros = (await membrosPorCaixa(d, agora))?.get(conversa.inbox)
    if (!membros) return falha(502, 'Não consegui conferir os atendentes agora. Tente de novo.', 'agentes')
    if (!membros.some(a => a.id === p.agente_id)) return falha(400, 'Esse atendente não está na caixa desta conversa.', 'atendente')
  }
  if (conversa.atendente === p.agente_id) return certo({ agente_id: p.agente_id, ja_estava: true })

  try {
    await d.pedir('POST', `/conversations/${conversa.id}/assignments`, { assignee_id: p.agente_id })
  } catch (e) {
    avisar('atribuir', e)
  }
  const depois = await d.pedir('GET', `/conversations/${conversa.id}`).catch(() => null)
  if (!depois || idDoAgente(depois.meta?.assignee) !== p.agente_id) {
    return falha(502, p.agente_id ? 'Não consegui passar a conversa agora. Tente de novo.' : 'Não consegui tirar o atendente agora. Tente de novo.', 'atribuir')
  }
  console.log(`[conversas] conversa ${conversa.id}: atendente ${p.agente_id ?? 'ninguém'} por ${quem.id}`)
  return certo({ agente_id: p.agente_id })
}
