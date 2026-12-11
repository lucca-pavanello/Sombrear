/**
 * O arquivo da Tabela de Preços (Excel e PDF) com a cara da Sombrear.
 *
 * Só monta o documento: não lê banco nem baixa nada (isso é `exportarPrecos.ts`),
 * então dá para gerar um exemplo com dados de teste. Nada aqui entra no cálculo;
 * a coluna "Preço final ao cliente" usa os MESMOS parâmetros e padrões do
 * `simulador.ts` — se o motor mudar a conta, a `RegraVenda` da tabela muda junto.
 *
 * O molde segue o dos relatórios da ENGEALL no CRM (be-authority-ecossistema,
 * `lib/pdfTimbrado.ts`): topo com a marca, o título e a data; os campos no jeito
 * rótulo e valor ("O que é" / "O cliente paga"); o cabeçalho da tabela que se
 * repete a cada página; "Página X de Y". Aqui a marca é a faixa laranja de
 * `pdfMarca.ts`, a mesma dos outros PDFs do dash.
 */
import type { Workbook, Worksheet, Fill, Borders } from 'exceljs'
import type { jsPDF } from 'jspdf'
import { TEMA_TABELA, faixaMarca, rodapeMarca } from '@/lib/pdfMarca'
import { fraseDaAba, lerParametro, nomeValorCortina, ABAS_PRECOS, type AbaPrecosId, type FraseAba } from '@/lib/precos/telaPrecos'

/* ─── as tabelas ─────────────────────────────────────────────── */

/**
 * Como o custo daquela tabela vira preço de cliente, na conta do `simulador.ts`:
 * custo × markup × taxa^expo (expo 0 = sem taxa). Onde a regra não é única
 * (bandô do PH 50, barra) a tabela fica sem a coluna em vez de chutar.
 */
export interface RegraVenda {
  campos: string[]
  markup: string; mkPadrao: number; rotuloMarkup: string
  taxa: string; taxaPadrao: number; expo: 0 | 1 | 2
}
const PERSIANA = { markup: 'markup_venda', mkPadrao: 2.8, rotuloMarkup: 'margem de venda', taxa: 'taxa_parcelamento', taxaPadrao: 1.06, expo: 2 } as const
const ACABAMENTO = { markup: 'markup_acabamento', mkPadrao: 2.2, rotuloMarkup: 'margem de acabamento', taxa: 'taxa_parcelamento', taxaPadrao: 1.06, expo: 2 } as const
/** motorização: markup próprio e SEM a taxa do parcelado (simulador.ts, Rolo Motorizado) */
const MOTOR = { markup: 'markup_motorizacao', mkPadrao: 2.24, rotuloMarkup: 'margem de motorização', taxa: 'taxa_parcelamento', taxaPadrao: 1.06, expo: 0 } as const

export interface TabelaExport {
  tabela: string
  /** título no PDF e no menu "Uma tabela só" */
  titulo: string
  /** nome da aba no Excel (até 31 letras, sem / \ ? * [ ] :) */
  aba: string
  /** a aba da tela de onde ela vem: dá o grupo e a frase "o cliente paga" */
  tela: AbaPrecosId
  ordem: string[]
  venda?: RegraVenda
  /** "O que é" desta tabela, quando a frase da aba da tela fala de outra coisa */
  sobre?: string
  /** tabela de quantidades/vínculos, sem preço: não leva a frase "o cliente paga" */
  semPreco?: boolean
  /** uma linha a mais, própria desta tabela */
  nota?: string
  /** no PDF vira grade (linhas × colunas), como na tela, em vez de uma linha por medida */
  matrizPdf?: { linhas: string; colunas: string; valor: string }
  /** não existe pronta no banco: é montada na hora, como na tela */
  derivada?: 'escada'
}

/** Na ordem da tela (`ABAS_PRECOS`), com os nomes de loja de lá. */
export const TABELAS: TabelaExport[] = [
  { tabela: 'precos_tecidos', titulo: 'Tecidos', aba: 'Tecidos', tela: 'tecidos', ordem: ['nome', 'largura'],
    venda: { ...PERSIANA, campos: ['preco'] } },
  { tabela: 'precos_tecido_modelos', titulo: 'Tecidos · modelos de cada tecido', aba: 'Tecidos · modelos', tela: 'tecidos',
    ordem: ['tecido_nome', 'modelo'], semPreco: true, sobre: 'quais modelos cada tecido pode fazer. Tecido sem modelo fica fora do orçamento por voz e da Amanda.' },
  { tabela: 'precos_promocoes', titulo: 'Promoções', aba: 'Promoções', tela: 'promocoes', ordem: ['inicio'] },
  { tabela: 'precos_artigos', titulo: 'PV e PH 25mm', aba: 'PV e PH 25mm', tela: 'artigos', ordem: ['categoria', 'nome'],
    venda: { ...PERSIANA, markup: 'markup_venda_pv_ph', mkPadrao: 1.8, rotuloMarkup: 'margem de PV/PH', campos: ['preco'] } },
  { tabela: 'precos_ph50', titulo: 'PH 50mm', aba: 'PH 50mm', tela: 'ph50', ordem: ['modelo', 'cor'],
    venda: { markup: 'markup_venda_ph50', mkPadrao: 1.95, rotuloMarkup: 'margem do PH 50', taxa: 'taxa_ph50', taxaPadrao: 1.07, expo: 1,
      campos: ['preco_cadarco', 'preco_fita'] },
    nota: 'O bandô do PH 50 tem margem própria e soma um valor fixo por peça, por isso não ganha coluna de preço final.' },
  { tabela: 'precos_ferragem_familias', titulo: 'Ferragens · famílias', aba: 'Ferragens · famílias', tela: 'ferragens',
    ordem: ['familia', 'cor', 'espessura'], semPreco: true, sobre: 'de que largura a que largura cada ferragem é vendida, e de quanto em quanto.' },
  { tabela: 'precos_ferragem_componentes', titulo: 'Ferragens · peças', aba: 'Ferragens · peças', tela: 'ferragens',
    ordem: ['familia', 'cor', 'espessura', 'item'], venda: { ...PERSIANA, campos: ['valor'] },
    sobre: 'custo de cada peça da ferragem de Rolô e Double, por metro ou fixa.' },
  { tabela: 'precos_ferragem_escada', titulo: 'Ferragens · custo por largura', aba: 'Ferragens · por largura', tela: 'ferragens',
    ordem: ['familia', 'cor', 'espessura', 'largura'], derivada: 'escada', venda: { ...PERSIANA, campos: ['custo'] },
    sobre: 'custo da ferragem inteira em cada largura: soma das peças por metro × largura + peças fixas (a mesma tabela que a tela monta).' },
  { tabela: 'precos_romana_matriz', titulo: 'Romana · custo por medida', aba: 'Romana', tela: 'ferragens', ordem: ['altura', 'largura'],
    venda: { ...PERSIANA, campos: ['custo'] }, sobre: 'custo da ferragem da Romana em cada medida. A medida usa o valor mais próximo para cima.',
    matrizPdf: { linhas: 'altura', colunas: 'largura', valor: 'custo' } },
  { tabela: 'precos_motor_estrutura', titulo: 'Motorizado · estrutura', aba: 'Motorizado · estrutura', tela: 'motor', ordem: ['largura'],
    venda: { ...MOTOR, campos: ['valor', 'valor_extra'] }, sobre: 'custo da estrutura motorizada em cada largura e faixa de altura.' },
  { tabela: 'precos_motor_componentes', titulo: 'Motorizado · motores e peças', aba: 'Motorizado · peças', tela: 'motor', ordem: ['item'],
    venda: { ...MOTOR, campos: ['custo'] }, sobre: 'custo dos motores, controles e peças avulsas da motorização.' },
  { tabela: 'precos_bandos', titulo: 'Bandô · cadarços e pares por largura', aba: 'Bandô', tela: 'bandos', ordem: ['cor', 'largura'], semPreco: true,
    sobre: 'quantos cadarços e pares o bandô leva em cada largura.' },
  { tabela: 'precos_bandos_params', titulo: 'Bandô · valores', aba: 'Bandô · valores', tela: 'bandos', ordem: ['cor'],
    venda: { ...ACABAMENTO, campos: ['preco_metro'] },
    sobre: 'valor por metro, dos cadarços e do par do bandô.',
    nota: 'O bandô inteiro sai da conta largura × valor por metro + cadarços + par; a coluna de preço final é só a do metro.' },
  { tabela: 'precos_barra_faixas', titulo: 'Barra niveladora', aba: 'Barra niveladora', tela: 'barra', ordem: ['largura_min'], semPreco: true,
    sobre: 'quantas presilhas a barra niveladora leva a partir de cada largura.' },
  { tabela: 'precos_colocacao', titulo: 'Instalação', aba: 'Instalação', tela: 'colocacao', ordem: ['ml_min'] },
  { tabela: 'precos_cortina_tecidos', titulo: 'Cortinas · tecidos e forros', aba: 'Cortinas · tecidos', tela: 'cortinas', ordem: ['tipo', 'nome'],
    sobre: 'tecidos e forros da cortina, com o preço de venda por metro.' },
  { tabela: 'precos_cortina_valores', titulo: 'Cortinas · valores e regras', aba: 'Cortinas · valores', tela: 'cortinas', ordem: ['chave'],
    sobre: 'mão de obra, trilhos, varões, descontos e as regras de corte da cortina.',
    nota: 'Linha sem valor = a loja ainda não informou; a calculadora recusa o orçamento em vez de chutar.' },
  { tabela: 'precos_parametros', titulo: 'Margens e taxas', aba: 'Margens e taxas', tela: 'parametros', ordem: ['chave'] },
]

const rotuloDaTela = (id: AbaPrecosId) => ABAS_PRECOS.find(a => a.id === id)?.label ?? id

/**
 * Os grupos do menu "Por grupo": as abas da tela com o mesmo nome, só as que
 * têm mais de uma tabela (a de uma tabela só já está em "Uma tabela só").
 */
const nomesDaTela = TABELAS.map(t => rotuloDaTela(t.tela))
export const GRUPOS: string[] = [...new Set(nomesDaTela)].filter(g => nomesDaTela.filter(x => x === g).length > 1)
export const grupoDa = (t: Pick<TabelaExport, 'tela'>) => rotuloDaTela(t.tela)

/* ─── colunas ────────────────────────────────────────────────── */

/** Colunas de controle do banco não interessam a quem abre o arquivo */
const OCULTAS = new Set(['id', 'created_at', 'updated_at', 'criado_em', 'atualizado_em', 'ordem'])

/** Valores que são fator, não dinheiro */
const NAO_E_DINHEIRO = new Set(['precos_parametros.valor', 'precos_cortina_valores.valor'])
const DINHEIRO_SOLTO = new Set(['bando_ml', 'aba_pc', 'preco_fita', 'preco_cadarco',
  'precos_bandos_params.par', 'precos_bandos_params.cd1', 'precos_bandos_params.cd2'])

const ehVenda = (campo: string) => campo.startsWith('__venda_')
export const ehDinheiro = (campo: string, tabela: string): boolean =>
  ehVenda(campo) || (!NAO_E_DINHEIRO.has(`${tabela}.${campo}`)
    && (/^(preco|valor|custo)/.test(campo) || /_(preco|valor|rs)$/.test(campo)
      || DINHEIRO_SOLTO.has(campo) || DINHEIRO_SOLTO.has(`${tabela}.${campo}`)))

/** Medida em metro: sempre com 2 casas */
const ehMedida = (campo: string) => /^(largura|altura|larg_|ml_|passo)/.test(campo)
/** Texto mesmo quando parece número (a cor "207" do PH 50 é código) */
const SEMPRE_TEXTO = new Set(['nome', 'cor', 'modelo', 'item', 'chave', 'categoria', 'familia', 'tipo', 'grupo', 'obs',
  'descricao', 'observacao', 'tecido_nome', 'alt_faixa', 'tipo_custo', '__nome'])

const ROTULOS: Record<string, string> = {
  nome: 'Nome', largura: 'Largura (m)', altura: 'Altura (m)', preco: 'Custo', tipo: 'Tipo',
  cor: 'Cor', categoria: 'Categoria', modelo: 'Modelo', familia: 'Família',
  espessura: 'Tubo (mm)', item: 'Peça', tipo_custo: 'Como cobra', valor: 'Custo', custo: 'Custo',
  ml_min: 'De (m)', ml_max: 'Até (m)', largura_min: 'A partir de (m)', largura_max: 'Até (m)',
  larg_min: 'Largura mínima (m)', larg_max: 'Largura máxima (m)', passo: 'De quanto em quanto (m)',
  chave: 'Parâmetro', descricao: 'Descrição', tecido_nome: 'Tecido', desconto_pct: 'Desconto (%)',
  inicio: 'Início', fim: 'Fim', ativa: 'Ativa', preco_fita: 'Custo com fita (m²)',
  preco_cadarco: 'Custo com cadarço (m²)', bando_ml: 'Bandô (por metro)', aba_pc: 'Aba (peça)',
  preco_cheio: 'Custo sem promoção', em_promocao: 'Em promoção', promo_fim: 'Promoção até',
  qtd_cd: 'Cadarços', qtd_par: 'Pares', qtd_presilhas: 'Presilhas', preco_metro: 'Custo por metro',
  par: 'Par', cd1: 'Cadarço 1', cd2: 'Cadarço 2', alt_faixa: 'Faixa de altura', obs: 'Observação',
  grupo: 'Motor', valor_extra: 'Custo extra', quantidade: 'Quantidade', largura_rolo: 'Largura do rolo (m)',
  fator: 'Fator', unidade: 'Unidade', observacao: 'Observação', __nome: 'Item',
}
const rotular = (campo: string) =>
  ROTULOS[campo] ?? campo.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())

const rotuloVenda = (campo: string) =>
  ['preco', 'valor', 'custo'].includes(campo) ? 'Preço final ao cliente'
    : `${rotular(campo).replace(/^Custo/, 'Preço final')}${/^Custo/.test(rotular(campo)) ? '' : ' · preço final'}`

/* ─── os blocos (uma tabela pronta para virar aba/página) ────── */

type Linhas = Record<string, unknown>[]
type Celula = string | number | Date | null

export interface Bloco {
  tabela: string; titulo: string; aba: string; tela: AbaPrecosId; grupo: string
  colunas: { campo: string; rotulo: string; tipo: 'dinheiro' | 'medida' | 'numero' | 'data' | 'texto'; venda: boolean }[]
  linhas: Celula[][]
  /** a conta da coluna de preço final, com os números de hoje */
  contaVenda?: string
  /** "O que é" próprio da tabela (senão, a frase da aba da tela) */
  sobre?: string
  semPreco?: boolean
  nota?: string
  matrizPdf?: TabelaExport['matrizPdf']
}

const num = (v: number, casas = 4) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas })

/**
 * A escada por largura quase nunca está gravada: a tela monta na hora a partir
 * das famílias (larg_min, larg_max, passo) e da soma das peças. Quando a família
 * TEM linha gravada, ela manda (o mesmo critério do PrecosGrid).
 */
export function montarEscada(familias: Linhas, componentes: Linhas, gravadas: Linhas): Linhas {
  const linhas: Linhas = []
  for (const fam of familias) {
    const mesma = (x: Record<string, unknown>) =>
      x.familia === fam.familia && x.cor === fam.cor && String(x.espessura) === String(fam.espessura)
    const jaGravada = gravadas.filter(mesma)
    if (jaGravada.length) {
      for (const g of [...jaGravada].sort((a, b) => Number(a.largura) - Number(b.largura))) {
        linhas.push({ familia: fam.familia, cor: fam.cor, espessura: fam.espessura, largura: Number(g.largura), custo: Number(g.custo) })
      }
      continue
    }
    const comps = componentes.filter(mesma)
    const porMetro = comps.filter(c => c.tipo_custo === 'por_metro').reduce((s, c) => s + Number(c.valor), 0)
    const fixo = comps.filter(c => c.tipo_custo === 'fixo').reduce((s, c) => s + Number(c.valor), 0)
    if (!(porMetro > 0 || fixo > 0)) continue
    const passo = Number(fam.passo) || 0.1
    for (let L = Number(fam.larg_min); L <= Number(fam.larg_max) + 1e-9; L += passo) {
      const largura = Math.round(L * 100) / 100
      linhas.push({ familia: fam.familia, cor: fam.cor, espessura: fam.espessura, largura,
        custo: Math.round((porMetro * largura + fixo) * 100) / 100 })
    }
  }
  return linhas
}

const pareceNumero = (v: unknown) => typeof v === 'number' ? Number.isFinite(v)
  : typeof v === 'string' && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v.trim())
const pareceData = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}($|[T ])/.test(v)

/** "2026-12-10" → Date em UTC (o Excel guarda o dia sem fuso) */
const paraData = (s: string) => new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))))

/**
 * Transforma o que veio do banco em blocos prontos.
 * `dados[tabela]` = as linhas (a escada já montada); tabela sem linha não vira aba em branco.
 */
export function montarBlocos(tabelas: TabelaExport[], dados: Record<string, Linhas | null | undefined>,
  parametros: { chave: string; valor: unknown }[]): Bloco[] {
  const param = lerParametro(parametros)
  const blocos: Bloco[] = []
  for (const t of tabelas) {
    const brutas = dados[t.tabela]
    if (!brutas?.length) continue
    let campos = [...new Set(brutas.flatMap(l => Object.keys(l)))].filter(c => !OCULTAS.has(c))
    let linhas = brutas.map(l => ({ ...l }))
    // cortina: o nome de loja da chave, o mesmo da tela
    if (t.tabela === 'precos_cortina_valores') {
      campos = ['__nome', ...campos]
      linhas = linhas.map(l => ({ ...l, __nome: nomeValorCortina(String(l.chave ?? ''), l.descricao as string | null) }))
    }

    // preço final ao lado de cada custo, pela regra daquela tabela
    let contaVenda: string | undefined
    const vendaDe: Record<string, string> = {}
    if (t.venda) {
      const r = t.venda
      const mk = param(r.markup, r.mkPadrao)
      const tx = param(r.taxa, r.taxaPadrao)
      const k = mk * tx ** r.expo
      const presentes = r.campos.filter(c => campos.includes(c))
      if (presentes.length) {
        contaVenda = r.expo === 0
          ? `Preço final = custo × ${num(mk)} (${r.rotuloMarkup}), sem a taxa do parcelado.`
          : `Preço final = custo × ${num(mk)} (${r.rotuloMarkup}) × ${num(tx)}${r.expo === 2 ? '²' : ''} (taxa${r.expo === 2 ? ' do parcelado' : ''}) = custo × ${num(k)}.`
        for (const c of presentes) {
          const s = `__venda_${c}`
          vendaDe[s] = c
          for (const l of linhas) {
            const v = l[c]
            l[s] = pareceNumero(v) && v !== '' ? Math.round(Number(v) * k * 100) / 100 : null
          }
        }
        // a coluna de preço final logo depois do custo dela
        const ordenados: string[] = []
        for (const c of campos) { ordenados.push(c); if (presentes.includes(c)) ordenados.push(`__venda_${c}`) }
        campos = ordenados
      }
    }

    const colunas = campos.map(campo => {
      const venda = ehVenda(campo)
      const valores = linhas.map(l => l[campo]).filter(v => v != null && v !== '')
      const tipo: Bloco['colunas'][number]['tipo'] =
        ehDinheiro(campo, t.tabela) ? 'dinheiro'
          : SEMPRE_TEXTO.has(campo) ? 'texto'
          : valores.length && valores.every(pareceData) ? 'data'
          : valores.length && valores.every(pareceNumero) ? (ehMedida(campo) ? 'medida' : 'numero')
          : 'texto'
      const rotulo = venda ? rotuloVenda(vendaDe[campo]) : NAO_E_DINHEIRO.has(`${t.tabela}.${campo}`) ? 'Valor' : rotular(campo)
      return { campo, venda, tipo, rotulo }
    })

    const celulas = linhas.map(l => colunas.map(({ campo, tipo }): Celula => {
      const v = l[campo]
      if (v == null || v === '') return null
      if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
      if (tipo === 'data' && typeof v === 'string') return paraData(v)
      if ((tipo === 'dinheiro' || tipo === 'medida' || tipo === 'numero') && pareceNumero(v)) return Number(v)
      return String(v)
    }))

    blocos.push({ tabela: t.tabela, titulo: t.titulo, aba: t.aba, tela: t.tela, grupo: grupoDa(t),
      colunas, linhas: celulas, contaVenda, sobre: t.sobre, semPreco: t.semPreco, nota: t.nota, matrizPdf: t.matrizPdf })
  }
  return blocos
}

/* ─── o documento ────────────────────────────────────────────── */

export interface DocPrecos {
  /** "Tabela de Preços", o grupo ou a tabela escolhida */
  titulo: string
  geradoEm: Date
  blocos: Bloco[]
  /** os parâmetros do banco, para a frase "o cliente paga" com os números de hoje */
  parametros: { chave: string; valor: unknown }[]
  /** o "S" da marca em PNG (public/pwa-192.png); sem ele, a capa fica só com o nome */
  logoPng?: Uint8Array | null
}

const LARANJA = 'E8701A'
const LARANJA_ESCURO = 'C45E14'
const CREME = 'FCF8F5'
const LINHA = 'E2D9D0'
const CINZA = '6B6B6B'
const TINTA = '1F1F1F'

const dataHora = (d: Date) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fraseDe = (doc: DocPrecos) => {
  const param = lerParametro(doc.parametros)
  return (id: AbaPrecosId): FraseAba => fraseDaAba(id, param)
}
/** a frase "o cliente paga" da aba da tela, menos nas tabelas sem preço */
const pagaDe = (b: Bloco, f: FraseAba) => (b.semPreco ? undefined : f.clientePaga)
/** "o cliente paga" começa minúsculo na tela (vem depois do rótulo); no arquivo vira frase */
const frase = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

const FORMATO: Record<Bloco['colunas'][number]['tipo'], string | undefined> = {
  dinheiro: '"R$" #,##0.00', medida: '0.00', numero: undefined, data: 'dd/mm/yyyy', texto: undefined,
}

/* ── Excel ── */

const solido = (cor: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${cor}` } })
const bordaFina = (cor = LINHA): Partial<Borders> => ({ bottom: { style: 'thin', color: { argb: `FF${cor}` } } })

/** a altura que um texto longo precisa numa célula mesclada (o Excel não calcula sozinho) */
const alturaPara = (texto: string, larguraChars: number, linhaPt = 15) =>
  Math.max(1, Math.ceil(texto.length / Math.max(larguraChars * 1.2, 10))) * linhaPt + 3

function larguraDaColuna(b: Bloco, k: number) {
  const col = b.colunas[k]
  const amostra = b.linhas.slice(0, 300).map(l => {
    const v = l[k]
    if (v == null) return 1
    if (v instanceof Date) return 10
    if (typeof v === 'number') return col.tipo === 'dinheiro' ? `R$ ${v.toFixed(2)}`.length + 2 : String(v).length
    return v.length
  })
  const cabecalho = Math.min(col.rotulo.length, 18)
  return Math.min(Math.max(cabecalho, ...amostra) + 3, col.tipo === 'texto' ? 48 : 22)
}

function bannerDaAba(ws: Worksheet, n: number, titulo: string, sub: string) {
  ws.mergeCells(1, 1, 1, n)
  const c = ws.getCell(1, 1)
  c.value = { richText: [
    { text: 'Sombrear', font: { bold: true, size: 15, color: { argb: 'FFFFFFFF' }, name: 'Calibri' } },
    { text: `   ${titulo}`, font: { bold: true, size: 12, color: { argb: 'FFFFFFFF' }, name: 'Calibri' } },
  ] }
  c.fill = solido(LARANJA)
  c.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(1).height = 30
  ws.mergeCells(2, 1, 2, n)
  const s = ws.getCell(2, 1)
  s.value = sub
  s.font = { size: 9, color: { argb: 'FFFFFFFF' } }
  s.fill = solido(LARANJA_ESCURO)
  s.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(2).height = 16
}

/** linha "Rótulo: texto" mesclada na largura da tabela; devolve a próxima linha */
function linhaDeTexto(ws: Worksheet, r: number, n: number, larguraChars: number, rotulo: string, texto: string,
  o: { corRotulo?: string; italico?: boolean } = {}) {
  ws.mergeCells(r, 1, r, n)
  const c = ws.getCell(r, 1)
  c.value = { richText: [
    { text: `${rotulo}  `, font: { bold: true, size: 10, color: { argb: `FF${o.corRotulo ?? TINTA}` } } },
    { text: texto, font: { size: 10, italic: o.italico, color: { argb: `FF${o.italico ? CINZA : TINTA}` } } },
  ] }
  c.alignment = { wrapText: true, vertical: 'top', indent: 1 }
  ws.getRow(r).height = alturaPara(`${rotulo}  ${texto}`, larguraChars)
  return r + 1
}

function abaDaTabela(wb: Workbook, doc: DocPrecos, b: Bloco, f: FraseAba) {
  const n = b.colunas.length
  const larguras = b.colunas.map((_, k) => larguraDaColuna(b, k))
  // a frase precisa de espaço: tabela estreita ganha folga na última coluna
  const total = larguras.reduce((a, x) => a + x, 0)
  if (total < 70) larguras[n - 1] += 70 - total
  const larguraChars = larguras.reduce((a, x) => a + x, 0)

  const ws = wb.addWorksheet(b.aba, {
    properties: { tabColor: { argb: `FF${LARANJA}` } },
    pageSetup: { paperSize: 9, orientation: n > 6 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.3 } },
    headerFooter: { oddFooter: `&L&8Sombrear · ${b.titulo}&R&8Página &P de &N` },
  })
  ws.columns = larguras.map(width => ({ width }))

  bannerDaAba(ws, n, b.titulo, `Tabela de Preços · gerado em ${dataHora(doc.geradoEm)}`)
  let r = 4
  r = linhaDeTexto(ws, r, n, larguraChars, 'O que é:', frase(b.sobre ?? f.oQueE))
  if (pagaDe(b, f)) r = linhaDeTexto(ws, r, n, larguraChars, 'O cliente paga:', frase(pagaDe(b, f)), { corRotulo: LARANJA_ESCURO })
  if (b.contaVenda) r = linhaDeTexto(ws, r, n, larguraChars, 'Nesta planilha:', b.contaVenda, { italico: true })
  if (b.nota) r = linhaDeTexto(ws, r, n, larguraChars, 'Atenção:', b.nota, { italico: true })
  r += 1

  // cabeçalho laranja, congelado e com filtro
  const cab = ws.getRow(r)
  b.colunas.forEach((col, k) => {
    const c = cab.getCell(k + 1)
    c.value = col.rotulo
    c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
    c.fill = solido(col.venda ? LARANJA_ESCURO : LARANJA)
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })
  cab.height = b.colunas.some((c, k) => c.rotulo.length > larguras[k] - 2) ? 30 : 20
  const linhaCab = r

  b.linhas.forEach((l, i) => {
    const row = ws.getRow(linhaCab + 1 + i)
    l.forEach((v, k) => {
      const col = b.colunas[k]
      const c = row.getCell(k + 1)
      c.value = v
      const fmt = FORMATO[col.tipo]
      if (fmt) c.numFmt = fmt
      c.font = { size: 10, bold: col.venda, color: { argb: `FF${col.venda ? LARANJA_ESCURO : TINTA}` } }
      c.border = bordaFina()
      c.alignment = { vertical: 'middle', horizontal: col.tipo === 'texto' ? 'left' : col.tipo === 'data' ? 'center' : 'right' }
      if (i % 2 === 1) c.fill = solido(CREME)
    })
  })

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: linhaCab, topLeftCell: `A${linhaCab + 1}`, activeCell: `A${linhaCab + 1}`, showGridLines: false }]
  ws.autoFilter = { from: { row: linhaCab, column: 1 }, to: { row: linhaCab + Math.max(b.linhas.length, 1), column: n } }
  ws.pageSetup.printTitlesRow = `${linhaCab}:${linhaCab}`
}

function base64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

function abaComoLer(wb: Workbook, doc: DocPrecos, fraseDa: (id: AbaPrecosId) => FraseAba) {
  const ws = wb.addWorksheet('Como ler', {
    properties: { tabColor: { argb: `FF${LARANJA_ESCURO}` } },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    headerFooter: { oddFooter: '&L&8Sombrear · Tabela de Preços&R&8Página &P de &N' },
    views: [{ showGridLines: false }],
  })
  ws.columns = [{ width: 8 }, { width: 26 }, { width: 48 }, { width: 58 }, { width: 9 }]
  const N = 5

  // o papel timbrado: o ícone laranja e "Sombrear" sobre o branco, a faixa laranja embaixo com a data
  for (let c = 1; c <= N; c++) ws.getCell(2, c).fill = solido(LARANJA)
  ws.getRow(1).height = 44
  ws.getRow(2).height = 18
  ws.mergeCells(1, 2, 1, 3)
  ws.getCell(1, 2).value = { richText: [
    { text: 'Sombrear', font: { bold: true, size: 22, color: { argb: `FF${LARANJA}` } } },
    { text: '   Cortinas e Persianas sob medida', font: { size: 10, color: { argb: `FF${CINZA}` } } },
  ] }
  ws.getCell(1, 2).alignment = { vertical: 'middle' }
  ws.mergeCells(1, 4, 1, 5)
  ws.getCell(1, 4).value = doc.titulo.toLocaleUpperCase('pt-BR')
  ws.getCell(1, 4).font = { bold: true, size: 13, color: { argb: `FF${TINTA}` } }
  ws.getCell(1, 4).alignment = { horizontal: 'right', vertical: 'middle', indent: 1 }
  ws.mergeCells(2, 1, 2, N)
  ws.getCell(2, 1).value = `Gerado em ${dataHora(doc.geradoEm)}  ·  os preços de hoje no dash`
  ws.getCell(2, 1).font = { size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getCell(2, 1).alignment = { vertical: 'middle', indent: 1 }
  if (doc.logoPng?.length) {
    const id = wb.addImage({ base64: base64(doc.logoPng), extension: 'png' })
    ws.addImage(id, { tl: { col: 0.2, row: 0.1 }, ext: { width: 46, height: 46 }, editAs: 'oneCell' })
  } else {
    // sem a imagem, o "S" branco no quadrado laranja, como o ícone do app
    ws.getCell(1, 1).value = 'S'
    ws.getCell(1, 1).font = { bold: true, size: 24, color: { argb: 'FFFFFFFF' } }
    ws.getCell(1, 1).fill = solido(LARANJA)
    ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' }
  }

  let r = 4
  ws.getCell(r, 2).value = 'Como ler esta planilha'
  ws.getCell(r, 2).font = { bold: true, size: 13, color: { argb: `FF${TINTA}` } }
  r += 1
  const dicas = [
    'Cada aba é uma tabela da tela Tabela de Preços do dash, com o mesmo nome. Clique no nome abaixo para ir até ela.',
    'Os valores em R$ são números: dá para somar, filtrar e fazer conta. O filtro fica na linha laranja do cabeçalho de cada aba.',
    'As colunas "Preço final ao cliente" (cabeçalho mais escuro) aplicam as margens e taxas de hoje a uma peça, sem arredondar. O orçamento arredonda o total para cima nos 10 centavos.',
    'É uma foto do dia: mudou um preço no dash, baixe de novo.',
  ]
  for (const d of dicas) {
    ws.mergeCells(r, 2, r, N)
    const c = ws.getCell(r, 2)
    c.value = `•  ${d}`
    c.font = { size: 10, color: { argb: `FF${TINTA}` } }
    c.alignment = { wrapText: true, vertical: 'top' }
    ws.getRow(r).height = alturaPara(d, 140, 14)
    r += 1
  }
  r += 1

  // o índice: aba, o que é e o que o cliente paga
  const cab = ws.getRow(r)
  ;['Aba', 'O que é', 'O cliente paga', 'Linhas'].forEach((t, k) => {
    const c = cab.getCell(k + 2)
    c.value = t
    c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
    c.fill = solido(LARANJA)
    c.alignment = { horizontal: k === 3 ? 'center' : 'left', vertical: 'middle', indent: k === 3 ? 0 : 1 }
  })
  cab.height = 20
  r += 1
  doc.blocos.forEach((b, i) => {
    const f = fraseDa(b.tela)
    const row = ws.getRow(r)
    const nome = row.getCell(2)
    nome.value = { text: b.aba, hyperlink: `#'${b.aba.replace(/'/g, "''")}'!A1` }
    nome.font = { bold: true, size: 10, color: { argb: `FF${LARANJA_ESCURO}` }, underline: true }
    const oque = frase(b.sobre ?? f.oQueE)
    row.getCell(3).value = oque
    row.getCell(4).value = frase(pagaDe(b, f)) || '—'
    row.getCell(5).value = b.linhas.length
    for (let c = 2; c <= N; c++) {
      const cel = row.getCell(c)
      if (c > 2) cel.font = { size: 10, color: { argb: `FF${c === 4 ? TINTA : CINZA}` } }
      cel.alignment = { wrapText: true, vertical: 'top', horizontal: c === 5 ? 'center' : 'left', indent: c === 5 ? 0 : 1 }
      cel.border = bordaFina()
      if (i % 2 === 1) cel.fill = solido(CREME)
    }
    row.height = Math.max(alturaPara(oque, 48, 14), alturaPara(frase(pagaDe(b, f)), 58, 14), 18)
    r += 1
  })
}

/** O .xlsx: a aba "Como ler" e uma aba por tabela. */
export async function planilhaPrecos(doc: DocPrecos): Promise<ArrayBuffer> {
  const mod = await import('exceljs')
  const ExcelJS = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Sombrear'
  wb.title = `${doc.titulo} · Sombrear`
  wb.created = doc.geradoEm
  const fraseDa = fraseDe(doc)
  abaComoLer(wb, doc, fraseDa)
  for (const b of doc.blocos) abaDaTabela(wb, doc, b, fraseDa(b.tela))
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

/* ── PDF ── */

const LARANJA_ESCURO_RGB: [number, number, number] = [196, 94, 20]

/** a Helvetica do jsPDF só desenha o que existe no WinAnsi (como o paraWinAnsi do molde da ENGEALL) */
const WIN_ANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'
export const paraPdf = (s: string) => s.replace(/✓/g, 'v').normalize('NFC').replace(/[^\x20-\x7E\xA0-\xFF]/gu, c =>
  WIN_ANSI_EXTRA.includes(c) ? c : (c.normalize('NFD').replace(/[^\x20-\x7E]/g, '') || ''))

const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
function textoDaCelula(v: Celula, tipo: Bloco['colunas'][number]['tipo']): string {
  if (v == null) return '—'
  if (v instanceof Date) return v.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  if (typeof v === 'number') {
    if (tipo === 'dinheiro') return brl(v)
    if (tipo === 'medida') return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
  }
  return paraPdf(v)
}

/** "O QUE É" pequeno em cima e o texto embaixo (os campos rótulo e valor do molde); devolve o y seguinte */
function campo(pdf: jsPDF, x: number, y: number, largura: number, rotulo: string, texto: string,
  o: { cor?: [number, number, number]; negrito?: boolean; italico?: boolean } = {}) {
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(6.8)
  pdf.setTextColor(...(o.cor ?? [120, 120, 120]))
  pdf.text(paraPdf(rotulo.toLocaleUpperCase('pt-BR')), x, y)
  pdf.setFont('helvetica', o.negrito ? 'bold' : o.italico ? 'italic' : 'normal'); pdf.setFontSize(9)
  pdf.setTextColor(o.italico ? 100 : 30)
  const linhas = pdf.splitTextToSize(paraPdf(texto), largura) as string[]
  pdf.text(linhas, x, y + 4.2)
  return y + 4.2 + linhas.length * 4 + 2.2
}

/** O PDF: capa com "Como ler" (quando tem mais de uma tabela) e uma seção por tabela. */
export async function pdfPrecos(doc: DocPrecos): Promise<jsPDF> {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const fraseDa = fraseDe(doc)
  const quando = dataHora(doc.geradoEm)
  const orientacao = (b: Bloco) => (b.matrizPdf || b.colunas.length > 7 ? 'landscape' : 'portrait') as 'landscape' | 'portrait'
  const umaSo = doc.blocos.length === 1
  const pdf = new JsPDF({ orientation: umaSo ? orientacao(doc.blocos[0]) : 'portrait', unit: 'mm', format: 'a4', compress: true })
  pdf.setProperties({ title: `${doc.titulo} · Sombrear`, creator: 'Sombrear' })
  const M = 14

  if (!umaSo) {
    const W = pdf.internal.pageSize.getWidth()
    let y = faixaMarca(pdf, paraPdf(doc.titulo), `Gerado em ${quando}`) + 4
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(30)
    pdf.text('Como ler', M, y); y += 6
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(60)
    for (const d of [
      'Cada seção é uma tabela da tela Tabela de Preços do dash, com o mesmo nome.',
      'A coluna "Preço final ao cliente" (cabeçalho mais escuro) aplica as margens e taxas de hoje a uma peça, sem arredondar; o orçamento arredonda o total para cima nos 10 centavos.',
      'É uma foto do dia: mudou um preço no dash, baixe de novo.',
    ]) {
      const ls = pdf.splitTextToSize(paraPdf(`•  ${d}`), W - M * 2) as string[]
      pdf.text(ls, M, y); y += ls.length * 4 + 1.5
    }
    y += 3
    autoTable(pdf, {
      startY: y,
      head: [['Tabela', 'O que é', 'O cliente paga', 'Linhas']],
      body: doc.blocos.map(b => {
        const f = fraseDa(b.tela)
        return [paraPdf(b.titulo), paraPdf(frase(b.sobre ?? f.oQueE)), paraPdf(frase(pagaDe(b, f)) || '—'), String(b.linhas.length)]
      }),
      ...TEMA_TABELA,
      headStyles: { ...TEMA_TABELA.headStyles, halign: 'left' },
      styles: { ...TEMA_TABELA.styles, fontSize: 7.8, cellPadding: 1.8, valign: 'top' },
      columnStyles: { 0: { cellWidth: 40, fontStyle: 'bold', textColor: LARANJA_ESCURO_RGB }, 3: { cellWidth: 16, halign: 'center' } },
      margin: { left: M, right: M, top: 38, bottom: 20 },
      didDrawPage: d => { if (d.pageNumber > 1) faixaMarca(pdf, paraPdf(doc.titulo), 'Como ler (continuação)') },
    })
  }

  doc.blocos.forEach((b, i) => {
    if (!(umaSo && i === 0)) pdf.addPage('a4', orientacao(b))
    const W = pdf.internal.pageSize.getWidth()
    const f = fraseDa(b.tela)
    const sub = b.grupo === b.titulo ? `Tabela de Preços · gerado em ${quando}` : `${b.grupo} · gerado em ${quando}`
    let y = faixaMarca(pdf, paraPdf(b.titulo), paraPdf(sub)) + 3
    y = campo(pdf, M, y, W - M * 2, 'O que é', frase(b.sobre ?? f.oQueE))
    if (pagaDe(b, f)) y = campo(pdf, M, y, W - M * 2, 'O cliente paga', frase(pagaDe(b, f)), { cor: LARANJA_ESCURO_RGB, negrito: true })
    if (b.contaVenda) y = campo(pdf, M, y, W - M * 2, 'Nesta tabela', b.contaVenda, { italico: true })
    if (b.nota) y = campo(pdf, M, y, W - M * 2, 'Atenção', b.nota, { italico: true })

    if (b.matrizPdf) { matrizNoPdf(pdf, autoTable, b, y); return }

    const direita = (t: Bloco['colunas'][number]['tipo']) => t === 'dinheiro' || t === 'medida' || t === 'numero'
    autoTable(pdf, {
      startY: y + 1,
      head: [b.colunas.map(c => paraPdf(c.rotulo))],
      body: b.linhas.map(l => l.map((v, k) => textoDaCelula(v, b.colunas[k].tipo))),
      ...TEMA_TABELA,
      styles: { ...TEMA_TABELA.styles, fontSize: 8, cellPadding: 1.8, valign: 'middle' },
      bodyStyles: { fontSize: 8, textColor: [30, 30, 30] },
      columnStyles: Object.fromEntries(b.colunas.map((c, k) => [k, {
        halign: direita(c.tipo) ? 'right' as const : c.tipo === 'data' ? 'center' as const : 'left' as const,
        ...(c.venda ? { fontStyle: 'bold' as const, textColor: LARANJA_ESCURO_RGB } : {}),
      }])),
      didParseCell: d => {
        // o preço final tem o cabeçalho mais escuro, como no Excel
        if (d.section === 'head' && b.colunas[d.column.index]?.venda) d.cell.styles.fillColor = LARANJA_ESCURO_RGB
      },
      didDrawPage: d => {
        // continuação: a faixa da marca de novo, com o nome da tabela
        if (d.pageNumber > 1) faixaMarca(pdf, paraPdf(b.titulo), paraPdf(`${b.grupo} · continuação`))
      },
      margin: { left: M, right: M, top: 38, bottom: 20 },
    })
  })

  rodapeMarca(pdf)
  return pdf
}

type AutoTable = typeof import('jspdf-autotable').default
const doisDigitos = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * A tabela de medida (Romana) como na tela: uma grade com as alturas nas linhas e
 * as larguras nas colunas — uma para o custo e outra para o preço final — em vez
 * de uma linha por medida (eram 30 páginas).
 */
function matrizNoPdf(pdf: jsPDF, autoTable: AutoTable, b: Bloco, y0: number) {
  const m = b.matrizPdf!
  const idx = (campo: string) => b.colunas.findIndex(c => c.campo === campo)
  const iL = idx(m.linhas), iC = idx(m.colunas)
  const chaves = (k: number) => [...new Set(b.linhas.map(l => Number(l[k])))].filter(Number.isFinite).sort((a, z) => a - z)
  const alturas = chaves(iL), larguras = chaves(iC)
  const M = 14
  let y = y0
  ;[idx(m.valor), idx(`__venda_${m.valor}`)].filter(k => k >= 0).forEach((k, n) => {
    const col = b.colunas[k]
    if (n > 0) {
      pdf.addPage('a4', 'landscape')
      y = faixaMarca(pdf, paraPdf(b.titulo), paraPdf(`${b.grupo} · ${col.rotulo}`)) + 3
    }
    const valor = new Map(b.linhas.map(l => [`${Number(l[iL])}|${Number(l[iC])}`, l[k]]))
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10)
    pdf.setTextColor(...(col.venda ? LARANJA_ESCURO_RGB : [30, 30, 30] as [number, number, number]))
    const titulo = paraPdf(`${col.rotulo} (R$)`)
    pdf.text(titulo, M, y + 3)
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(110)
    pdf.text(paraPdf(`   ${b.colunas[iL].rotulo} nas linhas, ${b.colunas[iC].rotulo.toLocaleLowerCase('pt-BR')} nas colunas.`),
      M + pdf.setFont('helvetica', 'bold').setFontSize(10).getTextWidth(titulo), y + 3)
    autoTable(pdf, {
      startY: y + 5,
      head: [[paraPdf('Alt. \ Larg.'), ...larguras.map(doisDigitos)]],
      body: alturas.map(a => [doisDigitos(a), ...larguras.map(c => {
        const v = valor.get(`${a}|${c}`)
        return typeof v === 'number' ? doisDigitos(v) : '—'
      })]),
      ...TEMA_TABELA,
      styles: { ...TEMA_TABELA.styles, fontSize: 5.3, cellPadding: { top: 0.6, bottom: 0.6, left: 0.5, right: 0.6 }, halign: 'right', overflow: 'visible' },
      headStyles: { ...TEMA_TABELA.headStyles, fontSize: 5.6, cellPadding: 0.9, halign: 'right', ...(col.venda ? { fillColor: LARANJA_ESCURO_RGB } : {}) },
      bodyStyles: { fontSize: 5.3, textColor: col.venda ? LARANJA_ESCURO_RGB : [30, 30, 30] },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'center', textColor: [30, 30, 30], fillColor: [246, 236, 226] } },
      margin: { left: M, right: M, top: 38, bottom: 20 },
      didDrawPage: d => { if (d.pageNumber > 1) faixaMarca(pdf, paraPdf(b.titulo), paraPdf(`${b.grupo} · continuação`)) },
    })
    y = 0
  })
}
