// Copiado de be-authority-ecossistema/plataforma/central/supabase/functions/_shared/modelos.ts
// (CRM da MIP, 28/11/2026), sem alteração. Corrigiu lá? Copie de novo.

// Modelos (templates) aprovados da Meta nas Conversas do CRM: a lista que a tela
// mostra e o envio. Puro. Portado do Garimpo (kit/supabase/functions/_shared/whatsapp/modelos.ts).
//
// Fonte: a Meta (Graph API da WABA, mesmo token da central-templates); sem o
// token, o que o Chatwoot sincronizou na caixa (`message_templates`), que atrasa
// o status. O formato dos dois é o mesmo ({ name, language, category, status,
// components }), então um leitor serve aos dois.
//
// O CRM só manda VARIÁVEL DO CORPO. Modelo com variável ou mídia no cabeçalho,
// ou botão com variável, aparece com `disponivel: false` e o motivo: o envio
// pelo Chatwoot sem esses parâmetros a Meta recusa.

/** botão do modelo como a conversa mostra: link abre, telefone e resposta rápida só aparecem */
export type BotaoModelo = { tipo: 'link' | 'telefone' | 'resposta'; texto: string; destino?: string }

/**
 * O que o cliente recebe além do corpo. A Meta manda o modelo inteiro; o Chatwoot e o espelho só guardavam
 * o corpo, e o histórico mostrava "clique no botão abaixo" sem botão nenhum (Keeps, 17/11/2026).
 */
export type PartesModelo = {
  /** cabeçalho de texto (o de foto, vídeo ou documento o CRM não manda) */
  cabecalho?: string
  rodape?: string
  botoes?: BotaoModelo[]
}

export type Modelo = {
  nome: string
  idioma: string
  categoria: string
  corpo: string
  /** quantos {{n}} o corpo pede (o maior n) */
  variaveis: number
  disponivel: boolean
  motivo?: string
} & PartesModelo

/** o de exemplo que toda WABA nasce com e o aviso interno da equipe: não são pra conversa */
const FORA = new Set(['hello_world', 'aviso_equipe_v1'])

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const tipo = (v: unknown) => String(v ?? '').toUpperCase()
const temVariavel = (v: unknown) => typeof v === 'string' && /\{\{[^}]+\}\}/.test(v)

/** quantos {{n}} o corpo pede (o maior n) */
export const totalDeCampos = (corpo: string) =>
  Math.max(0, ...[...corpo.matchAll(/\{\{(\d+)\}\}/g)].map((x) => Number(x[1])))

/** por que o CRM não consegue mandar este modelo; null = consegue */
function motivoDe(componentes: Obj[], corpo: string): string | null {
  const cabecalho = componentes.find((c) => tipo(c.type) === 'HEADER')
  if (cabecalho) {
    const formato = tipo(cabecalho.format || 'TEXT')
    if (formato !== 'TEXT') return 'Tem foto, vídeo ou documento no cabeçalho; o CRM ainda não manda esse tipo.'
    if (temVariavel(cabecalho.text)) return 'Tem campo no cabeçalho; o CRM só preenche campos do texto.'
  }
  const botoes = componentes.find((c) => tipo(c.type) === 'BUTTONS')
  const lista = Array.isArray(botoes?.buttons) ? (botoes!.buttons as unknown[]).map(obj) : []
  if (lista.some((b) => temVariavel(b.url) || ['COPY_CODE', 'OTP', 'FLOW', 'CATALOG', 'MPM'].includes(tipo(b.type)))) {
    return 'Tem botão com campo; o CRM só preenche campos do texto.'
  }
  if (/\{\{\s*[^\d\s}][^}]*\}\}/.test(corpo)) return 'Usa campo com nome; o CRM só preenche campos numerados.'
  return null
}

const TIPO_BOTAO: Record<string, BotaoModelo['tipo']> = { URL: 'link', PHONE_NUMBER: 'telefone' }

/** cabeçalho de texto, rodapé e botões dos componentes do modelo; só entra o que existe */
function partesDe(componentes: Obj[]): PartesModelo {
  const partes: PartesModelo = {}
  const cabecalho = componentes.find((c) => tipo(c.type) === 'HEADER')
  if (cabecalho && tipo(cabecalho.format || 'TEXT') === 'TEXT' && typeof cabecalho.text === 'string' && cabecalho.text.trim()) {
    partes.cabecalho = cabecalho.text.trim()
  }
  const rodape = componentes.find((c) => tipo(c.type) === 'FOOTER')?.text
  if (typeof rodape === 'string' && rodape.trim()) partes.rodape = rodape.trim()
  const lista = componentes.find((c) => tipo(c.type) === 'BUTTONS')?.buttons
  const botoes = (Array.isArray(lista) ? lista.map(obj) : []).flatMap((b): BotaoModelo[] => {
    const texto = typeof b.text === 'string' ? b.text.trim() : ''
    if (!texto) return []
    const t = TIPO_BOTAO[tipo(b.type)] ?? 'resposta'
    const destino = t === 'link' ? b.url : t === 'telefone' ? b.phone_number : null
    return [{ tipo: t, texto, ...(typeof destino === 'string' && destino.trim() ? { destino: destino.trim() } : {}) }]
  })
  if (botoes.length) partes.botoes = botoes
  return partes
}

/** a lista da Meta ou do Chatwoot no formato da tela: só aprovado, com corpo, sem os de fora; por nome */
export function lerModelos(lista: unknown): Modelo[] {
  if (!Array.isArray(lista)) return []
  const saida: Modelo[] = []
  for (const bruto of lista) {
    const b = obj(bruto)
    const nome = typeof b.name === 'string' ? b.name : ''
    if (!nome || FORA.has(nome) || tipo(b.status) !== 'APPROVED') continue
    const comps = Array.isArray(b.components) ? (b.components as unknown[]).map(obj) : []
    const corpo = comps.find((c) => tipo(c.type) === 'BODY')?.text
    if (typeof corpo !== 'string' || !corpo.trim()) continue
    const motivo = motivoDe(comps, corpo)
    saida.push({
      nome,
      idioma: typeof b.language === 'string' ? b.language : 'pt_BR',
      categoria: typeof b.category === 'string' ? b.category : '',
      corpo,
      variaveis: totalDeCampos(corpo),
      disponivel: !motivo,
      ...(motivo ? { motivo } : {}),
      ...partesDe(comps),
    })
  }
  return saida.sort((a, b) => a.nome.localeCompare(b.nome) || a.idioma.localeCompare(b.idioma))
}

export const TETO_CAMPO = 200

/**
 * Os parâmetros que a Meta aceita: a quantidade certa, cada um preenchido, sem
 * quebra de linha nem tab (a Meta recusa o envio inteiro com isso) e curto.
 * Devolve os valores limpos ou a frase pra quem está no CRM.
 */
export function validarParametros(m: Modelo, parametros: string[]): string[] | string {
  const n = m.variaveis
  if (parametros.length !== n) return `Este modelo pede ${n} ${n === 1 ? 'campo' : 'campos'}.`
  const limpos = parametros.map((p) => p.replace(/\s+/g, ' ').trim())
  if (limpos.some((p) => !p)) return 'Preencha todos os campos do modelo.'
  if (limpos.some((p) => p.length > TETO_CAMPO)) return `Cada campo vai até ${TETO_CAMPO} caracteres.`
  return limpos
}

/** o texto que o cliente recebe (fica no histórico do Chatwoot e no espelho) */
export const preencher = (m: Modelo, valores: string[]) =>
  m.corpo.replace(/\{\{(\d+)\}\}/g, (x, i: string) => valores[Number(i) - 1] ?? x)

/** `template_params` do Chatwoot 4.x (o mesmo do Garimpo) */
export const parametrosDoModelo = (m: Modelo, valores: string[]) => ({
  name: m.nome, category: m.categoria, language: m.idioma,
  processed_params: { body: Object.fromEntries(valores.map((v, i) => [String(i + 1), v])) },
})

/**
 * As partes fora do corpo, prontas pro histórico; null quando o modelo é só o corpo. `sufixo` entra no lugar
 * do {{1}} do botão de link (o informativo preenche com o token da obra).
 */
export function partesDoModelo(m: PartesModelo, sufixo?: string): PartesModelo | null {
  const botoes = m.botoes?.map((b) => (b.destino && sufixo ? { ...b, destino: b.destino.replace(/\{\{\s*1\s*\}\}/, sufixo) } : b))
  const partes: PartesModelo = {
    ...(m.cabecalho ? { cabecalho: m.cabecalho } : {}),
    ...(m.rodape ? { rodape: m.rodape } : {}),
    ...(botoes?.length ? { botoes } : {}),
  }
  return Object.keys(partes).length ? partes : null
}

/**
 * Mensagem de antes de 17/11/2026 só guardou o nome do modelo: as partes vêm da lista de hoje (a cópia da
 * caixa), que pode ter mudado desde o envio. Botão de link com campo fica sem destino (não dá pra saber o
 * valor que foi). Quem já tem alguma parte não é tocado.
 */
export function completarModelo<T extends { nome: string } & PartesModelo>(modelo: T, lista: Modelo[]): T {
  if (modelo.cabecalho || modelo.rodape || modelo.botoes?.length) return modelo
  const m = lista.find((x) => x.nome === modelo.nome)
  const partes = m ? partesDoModelo(m) : null
  if (!partes) return modelo
  const botoes = partes.botoes?.map(({ destino, ...b }) => (destino && !temVariavel(destino) ? { ...b, destino } : b))
  return { ...modelo, ...partes, ...(botoes ? { botoes } : {}) } as T
}

/**
 * O carimbo do modelo na mensagem do Chatwoot (`content_attributes`): o nome e, quando há, as partes fora do
 * corpo. As partes vão como TEXTO (JSON): valor simples o Chatwoot guarda e devolve no webhook com certeza
 * (é como o `autor` viaja), e o espelho lê de volta em `modeloDe` (_shared/espelho.ts). Não muda o `content`
 * nem o `template_params`: o que a Meta recebe é o mesmo.
 */
export function carimboDoModelo(m: Pick<Modelo, 'nome'> & PartesModelo, sufixo?: string): { modelo: string; modelo_partes?: string } {
  const partes = partesDoModelo(m, sufixo)
  return { modelo: m.nome, ...(partes ? { modelo_partes: JSON.stringify(partes) } : {}) }
}

/** o modelo pedido, se está na lista (aprovada) nesse idioma e o CRM consegue mandar; senão a frase da recusa */
export function modeloParaEnviar(lista: Modelo[], nome: string, idioma: string | null): Modelo | string {
  const m = lista.find((x) => x.nome === nome && (!idioma || x.idioma === idioma))
  if (!m) return 'Não achei esse modelo aprovado na Meta. Atualize a lista e escolha de novo.'
  if (!m.disponivel) return m.motivo ?? 'O CRM não consegue mandar este modelo.'
  return m
}
