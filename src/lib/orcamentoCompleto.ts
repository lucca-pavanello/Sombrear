/**
 * Orçamento completo (Calcular): quem grava as persianas em `orcamentos` é o
 * n8n (Supervisor, node "Create a row"), uma linha por persiana — as várias
 * medidas de uma persiana viram uma linha só, somadas pelo `persiana_grupo`.
 * As cortinas o n8n não conhece: quem grava é a edge function `simular`
 * (ação `salvar_cortinas`), uma linha por medida.
 *
 * Com mais de uma linha, é um pedido só: o dash cria o `pedidos` antes e
 * manda o `pedido_id` para os dois lados. Sem isso, `chavePedido` cai no id da
 * linha e um pedido de 4 itens vira 4 orçamentos.
 */

import type { CortinaConfig } from './cortina'

type AmbienteMinimo = {
  persianas: { medidas: unknown[] }[]
  /** ambiente de cortina: uma linha por medida */
  cortinas?: { medidas: unknown[] }[]
}

/** quantas linhas o pedido vai ter: uma por persiana que tem medida e uma por medida de cortina */
export function linhasDoOrcamento(ambientes: AmbienteMinimo[]): number {
  return ambientes.reduce((s, a) =>
    s + a.persianas.filter(p => p.medidas.length > 0).length
      + (a.cortinas ?? []).reduce((n, c) => n + c.medidas.length, 0), 0)
}

/** mesmo critério do Simulador: um item sozinho não precisa de pedido */
export function precisaDePedido(ambientes: AmbienteMinimo[]): boolean {
  return linhasDoOrcamento(ambientes) > 1
}

/* ── a árvore que a tela preenche ─────────────────────────────────────────── */

export type TipoAmbiente = 'persiana' | 'cortina'

/** Um ambiente é de persiana OU de cortina — nunca os dois. A lista do outro tipo fica vazia. */
export interface Ambiente {
  id: number
  ambiente: string
  tipo: TipoAmbiente
  persianas: Persiana[]
  cortinas: CortinaConfig[]
  collapsed: boolean
}

export interface Medida {
  id: number
  largura: string
  altura: string
  quantidade: string
}

export interface Persiana {
  id: number
  modelo: string
  tecido: string
  cor_ferragem: string
  acabamento: string
  /** porta dividida em peças com UM bandô: medida e quantidade próprias */
  bando_unico: boolean
  bando_largura: string
  bando_qtd: string
  economico_tipo: string
  medidas: Medida[]
}

export const MAIS_BARATO = 'MAIS BARATO (a partir de)'
export const MODEL_PH50 = 'PH_50'
export const PH50_ACABAMENTOS = ['Cadarço', 'Fita']

/**
 * A loja só tem ferragem preta no tubo 38. Acima de 2,51m de largura (ou 3,01m
 * de altura) a rolô exige tubo 50, que só existe em branca — avisamos aqui, na
 * hora de digitar, em vez de deixar o orçamento quebrar no agente.
 */
export function pretaIndisponivel(modelo: string, cor: string, largura: string, altura: string): boolean {
  if (!/rolo/i.test(modelo) || !/pret/i.test(cor)) return false
  const l = parseFloat(largura) || 0
  const a = parseFloat(altura) || 0
  return l >= 2.51 || a >= 3.01
}

export const medidaFilled = (m: Medida) =>
  parseFloat(m.largura) > 0 && parseFloat(m.altura) > 0 && parseInt(m.quantidade) >= 1

export const persianaFilled = (p: Persiana) =>
  !!(p.modelo && p.tecido && p.medidas.length > 0 && p.medidas.every(medidaFilled) &&
    (p.modelo !== MODEL_PH50 || PH50_ACABAMENTOS.includes(p.acabamento)))

/* ── total ao vivo: da persiana do formulário para a entrada do `simular` ──── */

const COM_TECIDO = new Set(['Rolo', 'Double', 'Romana'])
const ACABAMENTO_SIMULAR: Record<string, string> = {
  'Bando Branco': 'bando_branco', 'Bando Preto': 'bando_preto',
  'Barra Niveladora': 'barra', 'Kit Box': 'kit_box',
}

export interface OpcoesAoVivo {
  tecidos: string[]
  artigosPV: string[]
  artigosPH: string[]
  ph50: { valor: string; label: string }[]
}

export type EntradaAoVivo =
  /** dá para estimar: o corpo de `entrada` da ação `calcular` */
  | { entrada: Record<string, unknown> }
  /** preenchido, mas o Preço na hora não cobre este caso — o valor sai só no orçamento gerado */
  | { semEstimativa: string }
  /** ainda falta campo: nada a mostrar */
  | null

/**
 * Só traduz o que tem correspondência exata. Onde o orçamento gerado decide
 * algo que o Preço na hora não decide sozinho (tecido "mais barato", motor do
 * motorizado, nome que não está na tabela), a medida fica sem estimativa em vez
 * de receber um valor aproximado.
 *
 * `primeira`: o bandô de peça única vale UMA vez por persiana — vai só na
 * primeira medida, como no Preço na hora.
 */
export function entradaSimular(p: Persiana, m: Medida, primeira: boolean, opcoes: OpcoesAoVivo): EntradaAoVivo {
  const tecido = p.tecido.trim()
  if (!p.modelo || !tecido || !medidaFilled(m)) return null
  if (p.tecido === MAIS_BARATO) return { semEstimativa: 'O tecido mais barato é escolhido na hora de gerar.' }
  if (p.modelo === 'Rolo Motorizado') return { semEstimativa: 'No motorizado, o motor é definido na hora de gerar.' }

  const base = {
    largura: parseFloat(m.largura), altura: parseFloat(m.altura),
    quantidade: parseInt(m.quantidade) || 1,
    // o n8n trata tudo que não é preta como branca ("Sem" inclusive)
    corFerragem: /pret/i.test(p.cor_ferragem) ? 'PRETA' : 'BRANCA',
    incluirInstalacao: false,
  }
  const foraDaTabela = { semEstimativa: `"${tecido}" não está na tabela do Preço na hora.` }

  if (COM_TECIDO.has(p.modelo)) {
    if (!opcoes.tecidos.includes(tecido)) return foraDaTabela
    const bandoProprio = p.acabamento.startsWith('Bando') && p.bando_unico && primeira
    return { entrada: {
      ...base, modelo: p.modelo, tecido,
      acabamento: ACABAMENTO_SIMULAR[p.acabamento] ?? 'nenhum',
      bandoLargura: bandoProprio ? parseFloat(p.bando_largura.replace(',', '.')) || undefined : undefined,
      bandoQuantidade: bandoProprio ? parseInt(p.bando_qtd) || undefined : undefined,
    } }
  }
  if (p.modelo === 'PV' || p.modelo === 'PH_Aluminio') {
    const artigos = p.modelo === 'PV' ? opcoes.artigosPV : opcoes.artigosPH
    if (!artigos.includes(tecido)) return foraDaTabela
    return { entrada: { ...base, modelo: p.modelo, artigo: tecido, acabamento: 'nenhum' } }
  }
  if (p.modelo === MODEL_PH50) {
    if (!PH50_ACABAMENTOS.includes(p.acabamento)) return null
    // a planilha escreve "Madeira 50mm - 2002"; o motor guarda modelo e cor separados
    const item = opcoes.ph50.find(o => o.label.replace(' · ', ' - ') === tecido)
    if (!item) return foraDaTabela
    return { entrada: {
      ...base, modelo: p.modelo, artigo: item.valor, acabamento: 'nenhum',
      ph50Acabamento: p.acabamento === 'Fita' ? 'fita' : 'cadarco', ph50Bando: false,
    } }
  }
  return { semEstimativa: `${p.modelo} não tem Preço na hora.` }
}

/* ── o resumo lateral ─────────────────────────────────────────────────────── */

export interface LinhaResumo {
  /** "Rolo BK BRANCO 1.50×2.20 ×2" */
  descricao: string
  /** valor em até 4x; null enquanto não há número (calculando, erro ou sem estimativa) */
  valor: number | null
  avista: number | null
  calculando: boolean
  /** por que não há valor — vai em âmbar na linha */
  aviso: string | null
  /** o aviso tem conserto pronto: trocar a ferragem desta persiana para branca, ou pedir a conta de novo */
  correcao?: { tipo: 'branca'; ambienteId: number; persianaId: number } | { tipo: 'repetir' }
}

export interface ResumoAmbiente {
  id: number
  nome: string
  /** soma das quantidades das medidas preenchidas */
  pecas: number
  linhas: LinhaResumo[]
}

export interface TotaisResumo {
  total: number
  avista: number
  /** alguma linha preenchida ficou sem valor: o total é "a partir de" */
  parcial: boolean
  calculando: boolean
  /** soma das quantidades das linhas preenchidas */
  pecas: number
}

const r2 = (v: number) => Math.round((v + 1e-9) * 100) / 100

export function subtotalAmbiente(a: ResumoAmbiente): number | null {
  const comValor = a.linhas.filter(l => l.valor != null)
  return comValor.length ? r2(comValor.reduce((s, l) => s + l.valor!, 0)) : null
}

export function somarResumo(ambientes: ResumoAmbiente[]): TotaisResumo {
  const linhas = ambientes.flatMap(a => a.linhas)
  return {
    total: r2(linhas.reduce((s, l) => s + (l.valor ?? 0), 0)),
    avista: r2(linhas.reduce((s, l) => s + (l.avista ?? 0), 0)),
    parcial: linhas.some(l => l.valor == null && !l.calculando),
    calculando: linhas.some(l => l.calculando),
    pecas: ambientes.reduce((s, a) => s + a.pecas, 0),
  }
}
