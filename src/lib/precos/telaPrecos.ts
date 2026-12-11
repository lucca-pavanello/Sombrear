/**
 * Textos e regras de tela da Tabela de Preços (`TabPrecos.tsx`).
 *
 * Só tela: nada aqui entra no cálculo. Os multiplicadores das frases
 * "o cliente paga" são os MESMOS que `simulador.ts` lê de `precos_parametros`
 * (com os mesmos padrões); se o motor mudar a conta, esta frase tem que mudar
 * junto — o teste `precos-tela.test.ts` documenta cada uma.
 */

/* ─── abas: ordem do uso, em grupos com legenda ─────────────── */

export type GrupoAba = 'Dia a dia' | 'Persianas' | 'Acabamento e serviço' | 'Cortinas' | 'Regras da loja'

/** Os `id` são os mesmos de antes: `?secao=` continua abrindo a aba certa. */
export const ABAS_PRECOS = [
  { id: 'ia',         label: 'Assistente',        grupo: 'Dia a dia' },
  { id: 'tecidos',    label: 'Tecidos',           grupo: 'Dia a dia' },
  { id: 'promocoes',  label: 'Promoções',         grupo: 'Dia a dia' },
  { id: 'artigos',    label: 'PV e PH 25mm',      grupo: 'Persianas' },
  { id: 'ph50',       label: 'PH 50mm',           grupo: 'Persianas' },
  { id: 'ferragens',  label: 'Ferragens',         grupo: 'Persianas' },
  { id: 'motor',      label: 'Motorizado',        grupo: 'Persianas' },
  { id: 'bandos',     label: 'Bandô',             grupo: 'Acabamento e serviço' },
  { id: 'barra',      label: 'Barra niveladora',  grupo: 'Acabamento e serviço' },
  { id: 'colocacao',  label: 'Instalação',        grupo: 'Acabamento e serviço' },
  { id: 'cortinas',   label: 'Cortinas',          grupo: 'Cortinas' },
  { id: 'parametros', label: 'Margens e taxas',   grupo: 'Regras da loja' },
  { id: 'custos',     label: 'Custo de compra',   grupo: 'Regras da loja' },
] as const satisfies readonly { id: string; label: string; grupo: GrupoAba }[]

export type AbaPrecosId = typeof ABAS_PRECOS[number]['id']

/** Abas agrupadas na ordem em que aparecem; `visivel` filtra (ex.: custo de compra só admin). */
export function abasEmGrupos(visivel: (id: AbaPrecosId) => boolean = () => true) {
  const grupos: { grupo: GrupoAba; abas: typeof ABAS_PRECOS[number][] }[] = []
  for (const aba of ABAS_PRECOS) {
    if (!visivel(aba.id)) continue
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.grupo === aba.grupo) ultimo.abas.push(aba)
    else grupos.push({ grupo: aba.grupo, abas: [aba] })
  }
  return grupos
}

/* ─── número digitado (vírgula de loja) ─────────────────────── */

/**
 * Lê o que a pessoa digitou: "45,5", "45.5", "1.234,56", "R$ 1.500".
 * Vazio → null. Texto que não é número → NaN.
 * Ponto sozinho é decimal ("45.5"), exceto no formato de milhar com
 * 3 dígitos depois ("1.500", "12.000") — a tela agora mostra vírgula,
 * então ali o ponto é de milhar.
 */
export function lerNumero(entrada: unknown): number | null {
  if (entrada == null) return null
  if (typeof entrada === 'number') return Number.isFinite(entrada) ? entrada : NaN
  let s = String(entrada).replace(/R\$/gi, '').replace(/\s+/g, '').trim()
  if (s === '') return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  if (!/^-?\d+(\.\d+)?$/.test(s) && !/^-?\.\d+$/.test(s)) return NaN
  return Number(s)
}

/** Número para o campo de edição, com vírgula ("45,5"). Vazio fica vazio. */
export function numeroParaCampo(v: unknown): string {
  if (v == null || v === '') return ''
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  return String(n).replace('.', ',')
}

/**
 * Como a grade trata a coluna numérica ao salvar:
 * - 'preco': obrigatório e maior que zero (preço zerado sai de graça no orçamento)
 * - 'numero': obrigatório, zero vale (ex.: sim/não 0/1)
 * - 'opcional': vazio grava vazio (o motor entende "não tem")
 */
export type RegraNumero = 'preco' | 'numero' | 'opcional'

export type ResultadoValor = { ok: true; valor: number | null } | { ok: false; erro: string }

export function validarNumero(entrada: unknown, regra: RegraNumero = 'numero'): ResultadoValor {
  const n = lerNumero(entrada)
  if (n == null) return regra === 'opcional' ? { ok: true, valor: null } : { ok: false, erro: 'Falta o valor' }
  if (Number.isNaN(n)) return { ok: false, erro: 'Número inválido' }
  if (regra === 'preco' && n <= 0) return { ok: false, erro: 'O valor precisa ser maior que zero' }
  return { ok: true, valor: n }
}

/* ─── frase fixa de cada aba: o que é / o cliente paga ──────── */

const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })

/** Lê o parâmetro com o MESMO padrão que `simulador.ts` usa quando falta no banco. */
type LerParam = (chave: string, padrao: number) => number

export function lerParametro(parametros: { chave: string; valor: unknown }[] | undefined): LerParam {
  return (chave, padrao) => {
    const p = (parametros ?? []).find(x => x.chave === chave)
    const v = p ? Number(p.valor) : NaN
    return Number.isFinite(v) ? v : padrao
  }
}

/**
 * Cabeçalho fixo de cada aba. `comoFunciona` guarda as explicações que antes
 * ficavam soltas entre a busca e a grade; a tela mostra recolhido.
 */
export interface FraseAba { oQueE: string; clientePaga?: string; simulador: boolean; comoFunciona?: string[] }

/** Dicas das colunas da grade de tecidos de cortina (ⓘ no cabeçalho e "Como funciona"). */
export const DICAS_CORTINA = {
  venda: 'Preço de venda por metro de consumo.',
  uso: 'Use tecido para o pano da frente e forro para forro comum e blackouts.',
  fator: 'O fator franzido só vale para forro que vai franzido atrás: BK 100% = 1,5, os demais = 1,8 (vazio usa 1,8).',
  compra: 'Compra e Margem vêm do catálogo de custos e não se editam aqui: é o preço da loja marcada com ✓, e a coluna “Onde compra” diz qual. Para corrigir, use a aba Custo de compra.',
} as const

export function fraseDaAba(id: AbaPrecosId, param: LerParam): FraseAba {
  const taxa = num(param('taxa_parcelamento', 1.06))
  const dupla = (mk: number) => `este custo × ${num(mk)} (margem) × ${taxa} × ${taxa} (taxa do parcelado)`
  switch (id) {
    case 'ia':
      return { oQueE: 'peça a mudança de preço por texto ou por voz. O assistente propõe e você confirma.', simulador: false }
    case 'tecidos':
      return { oQueE: 'custo do tecido por m², em cada largura de rolo.',
        clientePaga: `${dupla(param('markup_venda', 2.8))}, junto com a ferragem.`, simulador: true,
        comoFunciona: [
          'Cada largura de rolo tem seu custo. O orçamento usa o menor rolo que cobre a medida.',
          'O tipo serve para buscas como “blackout mais barato”.',
          'O ícone % no fim da linha cria uma promoção já com o tecido escolhido.',
        ] }
    case 'promocoes':
      return { oQueE: 'desconto no custo de um tecido, por um período. Entra e sai sozinha nas datas.',
        clientePaga: 'o preço do tecido cai junto com o custo enquanto a promoção vale.', simulador: true }
    case 'artigos':
      return { oQueE: 'custo por m² de cada artigo de PV e PH Alumínio.',
        clientePaga: `${dupla(param('markup_venda_pv_ph', 1.8))}.`, simulador: true }
    case 'ph50':
      return { oQueE: 'custo por m² do PH 50mm (com cadarço ou com fita) e dos extras.',
        clientePaga: `este custo × ${num(param('markup_venda_ph50', 1.95))} (margem) × ${num(param('taxa_ph50', 1.07))} (taxa própria, uma vez só). O bandô tem conta própria.`,
        simulador: true,
        comoFunciona: [
          'A persiana sai com cadarço ou com fita (o cliente escolhe uma).',
          'Bandô e aba são extras. Vazio = não tem.',
        ] }
    case 'ferragens':
      return { oQueE: 'custo da ferragem de Rolô, Double e Romana.',
        clientePaga: `${dupla(param('markup_venda', 2.8))}, junto com o tecido.`, simulador: true,
        comoFunciona: [
          'Mude uma peça e a tabela inteira se refaz.',
          'Peças “Extra” são cobradas à parte e ficam fora da soma.',
          'Romana: clique num valor para mudar; Enter salva, Esc cancela. A medida usa o valor mais próximo para cima.',
        ] }
    case 'motor':
      return { oQueE: 'custo da estrutura motorizada, dos motores, controles e peças.',
        clientePaga: `este custo × ${num(param('markup_motorizacao', 2.24))} (margem), sem a taxa do parcelado. O tecido segue a conta da persiana.`,
        simulador: true }
    case 'bandos':
      return { oQueE: 'custo do bandô de Rolô e Double, por largura.',
        clientePaga: `${dupla(param('markup_acabamento', 2.2))}.`, simulador: true,
        comoFunciona: [
          'Conta do custo: largura × valor por metro + cadarços × (cadarço 1 + cadarço 2) + par.',
          'Mude um valor e as duas tabelas se refazem.',
        ] }
    case 'barra':
      return { oQueE: 'custo da barra niveladora, por largura.',
        clientePaga: `${dupla(param('markup_acabamento', 2.2))}.`, simulador: true }
    case 'colocacao':
      return { oQueE: 'valor da instalação por faixa de metros.',
        clientePaga: 'este valor, sem margem.', simulador: true,
        comoFunciona: [
          'Metros = largura × quantidade de peças do item.',
          'Acima da última faixa o orçamento sai com a instalação “sob consulta”, para combinar à parte.',
        ] }
    case 'cortinas':
      return { oQueE: 'em cortinas os valores já são o preço do cliente.',
        clientePaga: 'o valor da tabela, sem passar por margem.', simulador: true,
        comoFunciona: [DICAS_CORTINA.venda, DICAS_CORTINA.uso, DICAS_CORTINA.fator, DICAS_CORTINA.compra] }
    case 'parametros':
      return { oQueE: 'as margens e taxas que transformam custo em preço. Mudou aqui, muda todo orçamento.', simulador: true,
        comoFunciona: ['Errou? Dá para desfazer em Assistente › Últimas alterações.'] }
    case 'custos':
      return { oQueE: 'quanto a loja paga ao fornecedor. Não muda preço de cliente; alimenta a margem das cortinas.', simulador: false }
  }
}

/* ─── tecidos ───────────────────────────────────────────────── */

/** Tecidos sem nenhum modelo marcado: ficam fora do orçamento por voz e da busca da Amanda. */
export function tecidosSemModelo(tecidos: { nome: string }[], vinculos: { tecido_nome: string }[]): string[] {
  const comModelo = new Set(vinculos.map(v => v.tecido_nome))
  return [...new Set(tecidos.map(t => t.nome))].filter(n => !comModelo.has(n)).sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

/* ─── cortinas: nome de loja para cada chave de precos_cortina_valores ─── */

export type BlocoCortina = 'preco' | 'regra'

/**
 * Só chaves que `src/lib/cortina.ts` lê. Chave do banco que não está aqui
 * não entra na conta da cortina e vai para o bloco "guardado".
 */
export const ROTULOS_CORTINA: Record<string, { nome: string; bloco: BlocoCortina }> = {
  mo_valor:                     { nome: 'Mão de obra (por faixa de metros)', bloco: 'preco' },
  preco_colocacao:              { nome: 'Colocação (por metro de largura)', bloco: 'preco' },
  preco_fita_wave:              { nome: 'Fita/entretela do Wave (por metro)', bloco: 'preco' },
  preco_franzidor:              { nome: 'Franzidor de Pregas e Franzida (por metro)', bloco: 'preco' },
  preco_trilho_simples:         { nome: 'Trilho simples (por metro)', bloco: 'preco' },
  preco_trilho_duplo:           { nome: 'Trilho duplo (por metro)', bloco: 'preco' },
  preco_varao_simples:          { nome: 'Varão simples (por metro)', bloco: 'preco' },
  preco_varao_duplo:            { nome: 'Varão duplo (por metro)', bloco: 'preco' },
  desconto_avista_pct:          { nome: 'Desconto à vista (%)', bloco: 'preco' },
  acrescimo_parcelado_pct:      { nome: 'Acréscimo no parcelado (%)', bloco: 'preco' },
  mo_metragem:                  { nome: 'Metros de cada faixa de mão de obra', bloco: 'regra' },
  altura_limite_wave:           { nome: 'Altura em que o Wave vira irregular (m)', bloco: 'regra' },
  fator_wave_regular:           { nome: 'Fator do Wave regular', bloco: 'regra' },
  fator_wave_irregular:         { nome: 'Fator do Wave irregular', bloco: 'regra' },
  fator_prega_franzida:         { nome: 'Fator de Pregas e Franzida', bloco: 'regra' },
  largura_rolo_padrao:          { nome: 'Largura do rolo quando o tecido não diz (m)', bloco: 'regra' },
  passo_alturas:                { nome: 'Alturas de tecido sobem de quanto em quanto', bloco: 'regra' },
  acrescimo_entretela:          { nome: 'Sobra de entretela no corte, Wave e Pregas (m)', bloco: 'regra' },
  acrescimo_entretela_franzido: { nome: 'Sobra de entretela no corte, Franzida (m)', bloco: 'regra' },
  acrescimo_barra:              { nome: 'Sobra de barra no corte (m)', bloco: 'regra' },
  passo_varao:                  { nome: 'Varão vendido de quanto em quanto (m)', bloco: 'regra' },
  fator_franzido:               { nome: 'Fator do franzido atrás (quando o forro não diz)', bloco: 'regra' },
  franzido_leva_fita:           { nome: 'Franzido atrás leva franzidor? (1 = sim, 0 = não)', bloco: 'regra' },
  franzido_mo_igual:            { nome: 'Franzido atrás cobra mão de obra? (1 = sim, 0 = não)', bloco: 'regra' },
}

/** Nome de loja da chave; sem rótulo, usa a descrição do banco ou a chave legível. */
export function nomeValorCortina(chave: string, descricao?: string | null): string {
  return ROTULOS_CORTINA[chave]?.nome ?? (descricao?.trim() || chave.replace(/_/g, ' '))
}

export function separarValoresCortina<T extends { chave: string }>(valores: T[]) {
  const precos: T[] = [], regras: T[] = [], guardados: T[] = []
  for (const v of valores) {
    const r = ROTULOS_CORTINA[v.chave]
    if (!r) guardados.push(v)
    else if (r.bloco === 'preco') precos.push(v)
    else regras.push(v)
  }
  const ordem = Object.keys(ROTULOS_CORTINA)
  const porOrdem = (a: T, b: T) => ordem.indexOf(a.chave) - ordem.indexOf(b.chave)
  return { precos: precos.sort(porOrdem), regras: regras.sort(porOrdem), guardados }
}

/* ─── histórico: só o que mudou ─────────────────────────────── */

/** Campos de uma edição manual que realmente mudaram (antes ≠ depois). */
export function camposAlterados(antes: Record<string, unknown> | undefined, depois: Record<string, unknown> | undefined) {
  const out: { campo: string; antes: unknown; depois: unknown }[] = []
  for (const [k, v] of Object.entries(depois ?? {})) {
    const a = antes?.[k]
    const igual = a === v || (a != null && v != null && a !== '' && v !== '' && Number(a) === Number(v) && !Number.isNaN(Number(a)))
    if (!igual) out.push({ campo: k, antes: a, depois: v })
  }
  return out
}

/** Valor mais comum de uma lista (para resumir o grupo da parceira). */
export function valorMaisComum(valores: number[]): { valor: number; vezes: number } | null {
  if (valores.length === 0) return null
  const cont = new Map<number, number>()
  for (const v of valores) cont.set(v, (cont.get(v) ?? 0) + 1)
  let melhor: { valor: number; vezes: number } | null = null
  for (const [valor, vezes] of cont) if (!melhor || vezes > melhor.vezes) melhor = { valor, vezes }
  return melhor
}
