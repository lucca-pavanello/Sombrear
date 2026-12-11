/**
 * "Baixar tabelas" da Tabela de Preços: a planilha e o PDF com a cara da Sombrear.
 * Usa as fixtures de preço reais (precos-persiana/cortina.json).
 */
import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { ABAS_PRECOS } from '../precos/telaPrecos'
import { GRUPOS, TABELAS, montarBlocos, montarEscada, pdfPrecos, planilhaPrecos, type DocPrecos } from '../precos/documentoPrecos'
import persianaFix from './fixtures/precos-persiana.json'
import cortinaFix from './fixtures/precos-cortina.json'

type Linhas = Record<string, unknown>[]
const p = persianaFix as unknown as Record<string, Linhas>
const c = cortinaFix as unknown as Record<string, Linhas>
const dados: Record<string, Linhas> = {
  precos_tecidos: p.tecidos, precos_ferragem_componentes: p.componentes, precos_bandos: p.bandos,
  precos_bandos_params: p.bandoParams, precos_barra_faixas: p.barraFaixas, precos_colocacao: p.colocacao,
  precos_artigos: p.artigos, precos_ph50: p.ph50, precos_parametros: p.parametros, precos_romana_matriz: p.romana,
  precos_motor_estrutura: p.motorEstrutura, precos_motor_componentes: p.motorComponentes, precos_ferragem_familias: p.familias,
  precos_ferragem_escada: montarEscada(p.familias, p.componentes, []),
  precos_cortina_tecidos: c.tecidos, precos_cortina_valores: c.valores,
  precos_promocoes: [{ id: 1, tecido_nome: 'BK BRANCO', desconto_pct: 15, inicio: '2026-12-01', fim: '2026-12-31', ativa: true }],
}
const parametros = p.parametros as { chave: string; valor: unknown }[]
const param = (k: string) => Number(parametros.find(x => x.chave === k)?.valor)
const blocos = montarBlocos(TABELAS, dados, parametros)
const doc: DocPrecos = { titulo: 'Tabela de Preços', geradoEm: new Date(2026, 11, 10, 9, 30), blocos, parametros }

const coluna = (tabela: string, rotulo: string) => {
  const b = blocos.find(x => x.tabela === tabela)!
  return { b, k: b.colunas.findIndex(col => col.rotulo === rotulo) }
}

describe('tabelas do arquivo', () => {
  it('os grupos são as abas da tela, com o mesmo nome', () => {
    const daTela = ABAS_PRECOS.map(a => a.label)
    for (const g of GRUPOS) expect(daTela).toContain(g)
  })

  it('nome de aba do Excel é único, cabe em 31 letras e não usa caractere proibido', () => {
    const nomes = TABELAS.map(t => t.aba)
    expect(new Set(nomes).size).toBe(nomes.length)
    for (const n of [...nomes, 'Como ler']) expect(n).toMatch(/^[^\\/?*[\]:]{1,31}$/)
  })

  it('motorizado: preço final = custo × markup_motorizacao, SEM a taxa do parcelado (como o simulador)', () => {
    const { b, k } = coluna('precos_motor_componentes', 'Preço final ao cliente')
    const custo = b.colunas.findIndex(col => col.campo === 'custo')
    const l = b.linhas[0]
    expect(l[k]).toBeCloseTo(Math.round(Number(l[custo]) * param('markup_motorizacao') * 100) / 100, 2)
    expect(b.contaVenda).toMatch(/sem a taxa do parcelado/)
  })

  it('tecido: preço final = custo × markup_venda × taxa²', () => {
    const { b, k } = coluna('precos_tecidos', 'Preço final ao cliente')
    const custo = b.colunas.findIndex(col => col.campo === 'preco')
    const l = b.linhas[0]
    const mult = param('markup_venda') * param('taxa_parcelamento') ** 2
    expect(l[k]).toBeCloseTo(Math.round(Number(l[custo]) * mult * 100) / 100, 2)
  })

  it('código que parece número continua texto (cor "207" do PH 50) e data vira data', () => {
    const ph = blocos.find(x => x.tabela === 'precos_ph50')!
    expect(ph.colunas.find(col => col.campo === 'cor')!.tipo).toBe('texto')
    const promo = blocos.find(x => x.tabela === 'precos_promocoes')!
    expect(promo.colunas.find(col => col.campo === 'inicio')!.tipo).toBe('data')
  })

  it('cortina: cada chave ganha o nome de loja da tela', () => {
    const { b, k } = coluna('precos_cortina_valores', 'Item')
    const chave = b.colunas.findIndex(col => col.campo === 'chave')
    expect(b.linhas.find(l => l[chave] === 'preco_trilho_simples')![k]).toBe('Trilho simples (por metro)')
  })
})

describe('planilha', () => {
  it('capa "Como ler" + uma aba por tabela; preço é número em R$, cabeçalho congelado e com filtro', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await planilhaPrecos(doc))
    expect(wb.worksheets.map(w => w.name)).toEqual(['Como ler', ...blocos.map(b => b.aba)])

    const ws = wb.getWorksheet('Tecidos')!
    const view = ws.views[0] as { state: string; ySplit: number }
    expect(view.state).toBe('frozen')
    const cab = ws.getRow(view.ySplit)
    expect(cab.getCell(1).value).toBe('Nome')
    expect(ws.autoFilter).toBeTruthy()
    const preco = ws.getRow(view.ySplit + 1).getCell(4)
    expect(typeof preco.value).toBe('number')
    expect(preco.numFmt).toBe('"R$" #,##0.00')
    // a frase "o cliente paga" está no topo da aba
    const topo = [4, 5, 6].map(r => JSON.stringify(ws.getRow(r).getCell(1).value)).join(' ')
    expect(topo).toContain('O cliente paga')
  })
})

describe('pdf', () => {
  it('gera com capa e a Romana em grade (não 30 páginas de lista)', async () => {
    const pdf = await pdfPrecos(doc)
    expect(pdf.getNumberOfPages()).toBeLessThan(45)
    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(10_000)
  })
})
