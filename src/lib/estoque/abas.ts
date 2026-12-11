/**
 * Mapa das sub-abas de Estoque: nome de loja, grupo e ordem.
 *
 * Os ids são os de sempre (`/estoque/vendas`, `/estoque/acoes`…): só o nome na tela mudou,
 * então link antigo continua abrindo a mesma tela, sem redirecionamento.
 *
 * Na barra ficam só as telas com uso (Dia a dia e Cadastro). As que dependem de lançar
 * entrada e saída de material, e por isso estão vazias, moram na gaveta "Mais".
 */
export type GrupoEstoque = 'Dia a dia' | 'Cadastro' | 'Mais'

export interface AbaEstoque { id: string; label: string; grupo: GrupoEstoque }

export const ABAS_ESTOQUE: readonly AbaEstoque[] = [
  { id: 'sobras',        label: 'Sobras',             grupo: 'Dia a dia' },
  { id: 'mercado-livre', label: 'Mercado Livre',      grupo: 'Dia a dia' },
  { id: 'produtos',      label: 'Materiais',          grupo: 'Cadastro' },
  { id: 'fornecedores',  label: 'Fornecedores',       grupo: 'Cadastro' },
  { id: 'entradas',      label: 'Entradas',           grupo: 'Cadastro' },
  { id: 'visao-geral',   label: 'Resumo',             grupo: 'Mais' },
  { id: 'vendas',        label: 'Baixas avulsas',     grupo: 'Mais' },
  { id: 'localizacoes',  label: 'Onde fica',          grupo: 'Mais' },
  { id: 'analises',      label: 'Análises',           grupo: 'Mais' },
  { id: 'acoes',         label: 'O que comprar',      grupo: 'Mais' },
  { id: 'configuracao',  label: 'Ajustes de cálculo', grupo: 'Mais' },
]

/** Telas de detalhe que se abrem de dentro de "O que comprar" (não têm botão próprio). */
export const DETALHES_DE_ACOES = ['lead-time', 'mover', 'sugestao', 'ponto-pedido'] as const

/** `/estoque` sem sub-aba abre aqui. */
export const SUB_ESTOQUE_PADRAO = 'sobras'

export const FRASE_GAVETA_MAIS =
  'Estas telas dependem de lançar entradas e saídas de material. Como isso ainda não é feito, elas ficam vazias.'

/** Grupos visíveis na barra, na ordem. */
export function gruposDaBarra(): { grupo: Exclude<GrupoEstoque, 'Mais'>; abas: AbaEstoque[] }[] {
  return (['Dia a dia', 'Cadastro'] as const).map(grupo => ({
    grupo, abas: ABAS_ESTOQUE.filter(a => a.grupo === grupo),
  }))
}

export function abasDaGaveta(): AbaEstoque[] {
  return ABAS_ESTOQUE.filter(a => a.grupo === 'Mais')
}

/** Sub-aba a partir do caminho (`estoque`, `estoque/`, `estoque/vendas`). */
export function subDoCaminho(caminho: string): string {
  const sub = caminho.replace(/^\/+/, '').split('/')[1]
  return sub || SUB_ESTOQUE_PADRAO
}

/**
 * Qual botão da barra fica aceso para esta sub-aba: a própria, ou "mais" quando a tela
 * está na gaveta (inclusive os detalhes de O que comprar).
 */
export function botaoDaBarra(sub: string): string {
  const aba = ABAS_ESTOQUE.find(a => a.id === sub)
  if (aba && aba.grupo !== 'Mais') return aba.id
  return 'mais'
}

/** Nome da tela da gaveta que está aberta (para escrever no botão "Mais"), ou null. */
export function nomeNaGaveta(sub: string): string | null {
  if ((DETALHES_DE_ACOES as readonly string[]).includes(sub)) return labelDaAba('acoes')
  const aba = ABAS_ESTOQUE.find(a => a.id === sub)
  return aba && aba.grupo === 'Mais' ? aba.label : null
}

export function labelDaAba(id: string): string {
  return ABAS_ESTOQUE.find(a => a.id === id)?.label ?? id
}

/** Ordem para a animação de troca de tela (esquerda/direita). Detalhes vêm depois de tudo. */
export const ORDEM_SUBABAS: readonly string[] = [...ABAS_ESTOQUE.map(a => a.id), ...DETALHES_DE_ACOES]
