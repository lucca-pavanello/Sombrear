/**
 * Testar IA (Agente IA): a lógica pura da conversa de teste com a Amanda. O que vai e volta da edge function
 * `amanda-teste` e como cada ação simulada aparece na tela. Molde: o módulo testeIA do CRM da MIP.
 */

/** o que a Amanda faria no WhatsApp além de escrever (ferramenta chamada, mídia, aviso, passagem pra equipe) */
export type Acao = { nome: string; args: Record<string, unknown> }
/** etiquetas e memória do roteiro de passagem: a function devolve e a tela manda de volta, sem olhar dentro */
export type Estado = { etiquetas: string[]; memoria: Record<string, unknown> }
export type Nota = 'bom' | 'corrigir'

export interface Msg {
  id: string
  autor: 'cliente' | 'agente'
  bolhas: string[]
  /** a resposta crua do modelo (antes de virar bolhas): é ela que volta no histórico */
  saida?: string
  /** frase pronta do roteiro (pedido em andamento, atendente, cortina): não passou pela IA */
  fixa?: boolean
  acoes?: Acao[]
  imagens?: string[]
  erro?: string
  nota?: Nota
}

export type Turno = { autor: 'cliente' | 'agente'; texto: string; fixa?: boolean }
export type Resposta = { bolhas?: unknown; saida?: unknown; fixa?: unknown; acoes?: unknown; imagens?: unknown; estado?: unknown; com_equipe?: unknown }

export const ESTADO_INICIAL: Estado = { etiquetas: [], memoria: {} }

export const SUGESTOES = [
  'Oi, quanto custa uma persiana rolô 1,20 x 1,50?',
  'Qual a diferença do blackout pro tela solar?',
  'Vocês instalam? Quanto fica?',
  'Quero falar com uma atendente',
]

export const PASSOS = [
  'Escreva como um cliente escreveria no WhatsApp.',
  'Em cada resposta, marque Bom ou Corrigir e escreva o certo.',
  'A correção já vale nas próximas respostas do teste. Reinicie a conversa pra conferir.',
]

const str = (v: unknown) => (v === undefined || v === null || v === '' ? '' : String(v))
const corta = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)

/** só https entra num <img>: a tela não abre outra coisa que viesse na resposta */
export const ehImagemSegura = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u)

/** a resposta da function no formato da tela; o que vier fora do formato cai fora */
export function msgDaResposta(r: Resposta, id: string): Msg {
  const lista = (v: unknown) => (Array.isArray(v) ? v : [])
  return {
    id, autor: 'agente',
    bolhas: lista(r.bolhas).filter((b): b is string => typeof b === 'string'),
    saida: typeof r.saida === 'string' ? r.saida : '',
    fixa: r.fixa === true,
    acoes: lista(r.acoes).flatMap(a => {
      const nome = (a as Acao)?.nome, args = (a as Acao)?.args
      return typeof nome === 'string' && args && typeof args === 'object' && !Array.isArray(args) ? [{ nome, args }] : []
    }),
    imagens: lista(r.imagens).filter(ehImagemSegura),
  }
}

export function estadoDaResposta(r: Resposta, anterior: Estado): Estado {
  const e = r.estado as Partial<Estado> | undefined
  if (!e || !Array.isArray(e.etiquetas) || !e.memoria || typeof e.memoria !== 'object') return anterior
  return { etiquetas: e.etiquetas.filter((x): x is string => typeof x === 'string'), memoria: e.memoria as Record<string, unknown> }
}

/**
 * O histórico que a function recebe: a fala do agente volta crua (`saida`), como ficaria na memória da Amanda.
 * Mensagem que deu erro não entra (a IA não chegou a responder), e a do cliente que ficou sem resposta também não.
 */
export function turnosDe(msgs: Msg[]): Turno[] {
  return msgs.filter(m => !m.erro).flatMap((m): Turno[] => {
    if (m.autor === 'cliente') return m.bolhas.length ? [{ autor: 'cliente', texto: m.bolhas.join('\n') }] : []
    const texto = m.saida || m.bolhas.join('\n')
    return texto ? [{ autor: 'agente', texto, ...(m.fixa ? { fixa: true } : {}) }] : []
  })
}

/** a conversa que vai junto do feedback: como a pessoa leu (as bolhas), até a resposta avaliada */
export function conversaDoFeedback(msgs: Msg[], ate: number): Turno[] {
  return msgs.slice(0, ate + 1).filter(m => !m.erro && m.bolhas.length).map(m => ({ autor: m.autor, texto: m.bolhas.join('\n') }))
}

/** no WhatsApp a conversa que foi pra equipe sai da IA: o teste para ali também */
export const foiPraEquipe = (msgs: Msg[]) => msgs.some(m => m.acoes?.some(a => a.nome === 'passar_para_equipe'))

const CONSULTAS: Record<string, string> = {
  sobreEmpresa: 'Consultou as informações da loja',
  Consultor_Ambientes: 'Consultou o guia de ambientes',
  Catalogo_Sombrear: 'Consultou o catálogo',
  quebra_objecoes: 'Consultou o roteiro de objeções',
}
const MIDIA: Record<string, string> = {
  bando: 'as fotos e o áudio do bandô',
  instalacao: 'o áudio da instalação',
}

function orcamento(g: Record<string, unknown>): string {
  const medida = g.largura || g.altura ? `${str(g.largura) || '?'} x ${str(g.altura) || '?'}` : ''
  const qtd = str(g.quantidade) && str(g.quantidade) !== '1' ? `${str(g.quantidade)} un.` : ''
  return [str(g.modelo), medida, str(g.tecido), str(g.acabamento), qtd].filter(Boolean).join(' · ')
}

/** a frase de cada ação simulada, sem o ponto final */
export function fraseDaAcao(a: Acao): string {
  const g = a.args
  if (a.nome === 'frase_fixa') return 'Resposta pronta do roteiro, não escrita pela IA: corrigir aqui fica anotado, mas não muda no teste'
  if (a.nome === 'passar_para_equipe') return 'No WhatsApp, passaria a conversa pra equipe'
  if (a.nome === 'avisar_grupo') return `No WhatsApp, avisaria o grupo da equipe${g.texto ? `: "${corta(str(g.texto).replace(/\s+/g, ' '), 140)}"` : ''}`
  if (a.nome === 'Calcular_Orçamento') {
    const o = orcamento(g)
    return g.falhou ? `Tentou calcular o orçamento e não conseguiu${o ? ` (${o})` : ''}` : `Calculou o orçamento${o ? `: ${o}` : ''}`
  }
  if (a.nome in CONSULTAS) return `${CONSULTAS[a.nome]}${g.falhou ? ', e a consulta falhou' : ''}`
  if (a.nome === 'enviar_midia') {
    if (g.tipo === 'modelo') {
      const qual = [str(g.modelo), str(g.tecido), str(g.acabamento)].filter(Boolean).join(' · ')
      return g.sem_foto
        ? `No WhatsApp, enviaria a foto do modelo${qual ? ` ${qual}` : ''}, mas não há foto cadastrada pra ele`
        : `No WhatsApp, enviaria a foto do modelo${qual ? ` ${qual}` : ''} (a imagem acima)`
    }
    return `No WhatsApp, enviaria ${MIDIA[str(g.tipo)] ?? 'uma mídia'}`
  }
  return `No WhatsApp, chamaria ${a.nome}`
}

/** "10/12 às 16:44", no fuso da loja: a data da cópia do prompt que o teste usa */
export function dataDaVersao(iso: string | undefined): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const dia = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  return `${dia} às ${hora}`
}
