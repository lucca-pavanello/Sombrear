import { describe, expect, it } from 'vitest'
import { responsavelEfetivo, responsavelPadrao } from '../responsavelPadrao'
import { calcularAmbientesCortina, type AmbienteCortina, type CortinaConfig, type DadosCortina } from '../cortina'
import { linhasCortinaParaGravar, montarItensCortina } from '../cortinaPedido'
import {
  MAIS_BARATO, entradaSimular, linhasDoOrcamento, precisaDePedido, somarResumo, subtotalAmbiente,
  type LinhaResumo, type Medida, type Persiana, type ResumoAmbiente,
} from '../orcamentoCompleto'
import cortinaFix from './fixtures/precos-cortina.json'

const dCortina = cortinaFix as unknown as DadosCortina

describe('responsavelPadrao — o perfil só vale se bater com a lista de rotas', () => {
  it('nome igual ao da lista, com ou sem acento e caixa', () => {
    expect(responsavelPadrao('Stella')).toBe('Stella')
    expect(responsavelPadrao('rogerio')).toBe('Rogério')
    expect(responsavelPadrao('  THAIS ')).toBe('Thais')
  })

  it('nome completo do perfil cai no primeiro nome', () => {
    expect(responsavelPadrao('Stella Andrade Pavanello ')).toBe('Stella')
    expect(responsavelPadrao('Gregório Rodas Neto')).toBe('Gregório')
    expect(responsavelPadrao('Sueli Monteiro Silva')).toBe('Sueli')
  })

  it('quem não tem rota no n8n cai em Sombrear', () => {
    expect(responsavelPadrao('Lucca Andrade Pavanello')).toBe('Sombrear')
    expect(responsavelPadrao('arthur')).toBe('Sombrear')
    expect(responsavelPadrao('')).toBe('Sombrear')
    expect(responsavelPadrao(null)).toBe('Sombrear')
    expect(responsavelPadrao(undefined)).toBe('Sombrear')
  })

  it('primeiro nome não casa com rota de várias palavras', () => {
    expect(responsavelPadrao('Persianas Silva')).toBe('Sombrear')
    expect(responsavelPadrao('Persianas de Fábrica')).toBe('Persianas de Fábrica')
  })

  it('nunca devolve nome fora da lista', () => {
    expect(responsavelPadrao('Stella', ['Sombrear'])).toBe('Sombrear')
  })
})

describe('responsavelEfetivo — rascunho x perfil', () => {
  it('rascunho que só tem o "Sombrear" de fábrica segue o perfil', () => {
    expect(responsavelEfetivo({ responsavel: 'Sombrear' }, 'Stella Andrade Pavanello')).toBe('Stella')
    expect(responsavelEfetivo({ responsavel: '' }, 'Thais Andrade')).toBe('Thais')
  })

  it('escolha feita à mão vence o perfil — inclusive escolher Sombrear', () => {
    expect(responsavelEfetivo({ responsavel: 'Sombrear', responsavelManual: true }, 'Stella')).toBe('Sombrear')
    expect(responsavelEfetivo({ responsavel: 'Rogério', responsavelManual: true }, 'Stella')).toBe('Rogério')
  })

  it('rascunho antigo (sem a marca) com outro nome foi escolha de alguém', () => {
    expect(responsavelEfetivo({ responsavel: 'Thais' }, 'Stella')).toBe('Thais')
  })
})

const cortina = (extra: Partial<CortinaConfig> = {}): CortinaConfig => ({
  id: 1, modelo: 'wave', tecido: 'Tecido padrão', forro: null, suporte: 'trilho_simples',
  franzido: false, franzidoTecido: null, incluirColocacao: false,
  medidas: [{ largura: '2,00', altura: '2,60', quantidade: '1' }],
  ...extra,
})
const ctx = { responsavel: 'Stella', cliente: 'Maria', telefone: '17999990000', pedidoId: 'ped-1', userId: 'u-1' }

describe('montarItensCortina — a cortina vira linha de orçamento', () => {
  const ambientes: AmbienteCortina[] = [
    { id: 10, nome: 'Sala', cortinas: [cortina({
      id: 1, forro: 'Blackout 70%', incluirColocacao: true,
      medidas: [{ largura: '2,00', altura: '2,60', quantidade: '1' }, { largura: '1,60', altura: '2,60', quantidade: '2' }],
    })] },
    { id: 20, nome: '', cortinas: [cortina({ id: 2, modelo: 'pregas', suporte: 'varao_simples', medidas: [{ largura: '3.10', altura: '2.4', quantidade: '1' }] })] },
  ]
  const r = montarItensCortina(ambientes, dCortina)
  const motor = calcularAmbientesCortina(ambientes, dCortina)

  it('uma linha por medida, no ambiente certo', () => {
    expect(r.erros).toEqual([])
    expect(r.itens.map(i => [i.ambienteId, i.ambiente, i.largura, i.altura, i.quantidade])).toEqual([
      [10, 'Sala', 2, 2.6, 1],
      [10, 'Sala', 1.6, 2.6, 2],
      [20, '', 3.1, 2.4, 1],
    ])
  })

  it('o total é o do motor, sem conta nova: a soma das linhas bate no centavo com o parcelado', () => {
    expect(r.parcelado).toBe(motor.parcelado)
    expect(r.avista).toBe(motor.avista)
    const soma = (xs: number[]) => Math.round(xs.reduce((s, v) => s + v, 0) * 100) / 100
    expect(soma(r.itens.map(i => i.valor))).toBe(motor.parcelado)
    expect(soma(r.itens.map(i => i.avista))).toBe(motor.avista)
  })

  it('cada linha fica a no máximo 1 centavo do parcelado dela sozinha', () => {
    r.itens.forEach((i, k) => {
      expect(Math.abs(i.valor - motor.ok[k].resultado.parcelado)).toBeLessThanOrEqual(0.011)
    })
  })

  it('descreve modelo, suporte e o que vai junto', () => {
    expect(r.itens[0]).toMatchObject({
      modelo: 'Cortina Wave', tecido: 'Tecido padrão', suporte: 'Trilho simples',
      acabamentos: 'Forro Blackout 70% · Com colocação', descricao: 'Cortina Wave 2,00×2,60',
    })
    expect(r.itens[2]).toMatchObject({ modelo: 'Cortina Pregas', suporte: 'Varão simples', acabamentos: 'Sem' })
    expect(r.itens[0].observacoes).toContain('Mão de obra')
  })

  it('recusa do motor (varão duplo sem preço) aparece com o ambiente e não gera linha', () => {
    const comErro = montarItensCortina(
      [{ id: 7, nome: 'Quarto', cortinas: [cortina({ suporte: 'varao_duplo' })] }], dCortina)
    expect(comErro.itens).toEqual([])
    expect(comErro.erros).toHaveLength(1)
    expect(comErro.recusadas).toEqual([{ ambienteId: 7, descricao: 'Cortina Wave 2,00×2,60', erro: comErro.erros[0] }])
  })

  it('medida sem tamanho ou cortina sem tecido não vira linha', () => {
    const vazio = montarItensCortina([{ id: 1, nome: 'A', cortinas: [
      cortina({ tecido: '' }),
      cortina({ id: 2, medidas: [{ largura: '', altura: '2,6', quantidade: '1' }] }),
    ] }], dCortina)
    expect(vazio.itens).toEqual([])
    expect(vazio.erros).toEqual([])
  })

  it('linhas para gravar: mesmo pedido, fonte planilha, CALCULADO, sem custo inventado', () => {
    const linhas = linhasCortinaParaGravar(r.itens, ctx)
    expect(linhas).toHaveLength(3)
    expect(linhas[0]).toMatchObject({
      responsavel: 'Stella', cliente: 'Maria', telefone: '17999990000', ambiente: 'Sala',
      modelo: 'Cortina Wave', tecido: 'Tecido padrão', largura: 2, altura: 2.6, quantidade: 1,
      cor_ferragem_motor: 'Trilho simples', valor_venda: r.itens[0].valor,
      pedido_id: 'ped-1', status: 'CALCULADO', fechado: false, fonte: 'planilha', user_id: 'u-1',
      custo_tecido: null, custo_acabamento: null, custos_detalhe: null, margem: null,
    })
    expect(linhas[2].ambiente).toBeNull()
    expect(linhas.every(l => l.pedido_id === 'ped-1')).toBe(true)
  })
})

describe('pedido com cortina', () => {
  const persiana = (n: number) => ({ medidas: Array.from({ length: n }, () => ({})) })
  it('cada medida de cortina é uma linha', () => {
    expect(linhasDoOrcamento([{ persianas: [], cortinas: [persiana(2)] }])).toBe(2)
    expect(linhasDoOrcamento([{ persianas: [persiana(3)] }, { persianas: [], cortinas: [persiana(1)] }])).toBe(2)
  })
  it('só cortina também cria pedido quando há mais de uma linha', () => {
    expect(precisaDePedido([{ persianas: [], cortinas: [persiana(2)] }])).toBe(true)
    expect(precisaDePedido([{ persianas: [], cortinas: [persiana(1)] }])).toBe(false)
    expect(precisaDePedido([{ persianas: [persiana(1)] }, { persianas: [], cortinas: [persiana(1)] }])).toBe(true)
  })
})

const opcoes = {
  tecidos: ['BK BRANCO', 'DOUBLE  NATURAL'],
  artigosPV: ['RAMI (058)'], artigosPH: ['LISA'],
  ph50: [{ valor: 'Madeira 50mm|2002', label: 'Madeira 50mm · 2002' }],
}
const medida = (extra: Partial<Medida> = {}): Medida => ({ id: 1, largura: '1.50', altura: '2.20', quantidade: '2', ...extra })
const persiana = (extra: Partial<Persiana> = {}): Persiana => ({
  id: 5, modelo: 'Rolo', tecido: 'BK BRANCO', cor_ferragem: 'Sem', acabamento: 'Sem',
  bando_unico: false, bando_largura: '', bando_qtd: '', economico_tipo: 'Qualquer', medidas: [medida()],
  ...extra,
})
const entrada = (p: Persiana, primeira = true) => {
  const r = entradaSimular(p, p.medidas[0], primeira, opcoes)
  if (!r || !('entrada' in r)) throw new Error(`sem entrada: ${JSON.stringify(r)}`)
  return r.entrada
}
const semEstimativa = (p: Persiana) => {
  const r = entradaSimular(p, p.medidas[0], true, opcoes)
  return r && 'semEstimativa' in r ? r.semEstimativa : null
}

describe('entradaSimular — só estima o que tem correspondência exata', () => {
  it('rolô: medida, tecido e acabamento; "Sem" ferragem vira branca, como no n8n', () => {
    expect(entrada(persiana({ acabamento: 'Bando Branco' }))).toMatchObject({
      modelo: 'Rolo', tecido: 'BK BRANCO', largura: 1.5, altura: 2.2, quantidade: 2,
      corFerragem: 'BRANCA', acabamento: 'bando_branco', incluirInstalacao: false,
    })
    expect(entrada(persiana({ cor_ferragem: 'Preta', acabamento: 'Kit Box' }))).toMatchObject({ corFerragem: 'PRETA', acabamento: 'kit_box' })
    expect(entrada(persiana({ acabamento: 'Barra Niveladora' }))).toMatchObject({ acabamento: 'barra' })
  })

  it('bandô de peça única entra só na primeira medida', () => {
    const p = persiana({ acabamento: 'Bando Preto', bando_unico: true, bando_largura: '5,20', bando_qtd: '1' })
    expect(entrada(p, true)).toMatchObject({ bandoLargura: 5.2, bandoQuantidade: 1 })
    expect(entrada(p, false).bandoLargura).toBeUndefined()
  })

  it('PV e PH Alumínio usam o artigo; PH 50 acha modelo e cor pelo nome da planilha', () => {
    expect(entrada(persiana({ modelo: 'PV', tecido: 'RAMI (058)' }))).toMatchObject({ modelo: 'PV', artigo: 'RAMI (058)', acabamento: 'nenhum' })
    expect(entrada(persiana({ modelo: 'PH_Aluminio', tecido: 'LISA' }))).toMatchObject({ artigo: 'LISA' })
    expect(entrada(persiana({ modelo: 'PH_50', tecido: 'Madeira 50mm - 2002', acabamento: 'Fita' })))
      .toMatchObject({ artigo: 'Madeira 50mm|2002', ph50Acabamento: 'fita' })
  })

  it('o que o Preço na hora não decide fica sem estimativa, com o motivo', () => {
    expect(semEstimativa(persiana({ tecido: MAIS_BARATO }))).toMatch(/mais barato/)
    expect(semEstimativa(persiana({ modelo: 'Rolo Motorizado' }))).toMatch(/motor/)
    expect(semEstimativa(persiana({ tecido: 'TECIDO QUE NÃO EXISTE' }))).toMatch(/não está na tabela/)
    expect(semEstimativa(persiana({ modelo: 'Painel' }))).toMatch(/Painel/)
  })

  it('incompleto não gera chamada', () => {
    expect(entradaSimular(persiana({ modelo: '' }), medida(), true, opcoes)).toBeNull()
    expect(entradaSimular(persiana({ tecido: '' }), medida(), true, opcoes)).toBeNull()
    expect(entradaSimular(persiana(), medida({ altura: '' }), true, opcoes)).toBeNull()
    expect(entradaSimular(persiana({ modelo: 'PH_50', tecido: 'Madeira 50mm - 2002' }), medida(), true, opcoes)).toBeNull()
  })
})

describe('somarResumo — o total do resumo lateral', () => {
  const linha = (extra: Partial<LinhaResumo>): LinhaResumo =>
    ({ descricao: 'x', valor: null, avista: null, calculando: false, aviso: null, ...extra })
  const amb = (id: number, pecas: number, linhas: LinhaResumo[]): ResumoAmbiente => ({ id, nome: `A${id}`, pecas, linhas })

  it('soma persiana e cortina de todos os ambientes, sem perder centavo', () => {
    const t = somarResumo([
      amb(1, 2, [linha({ valor: 1200.1, avista: 1140.1 }), linha({ valor: 1199.9, avista: 1139.9 })]),
      amb(2, 1, [linha({ valor: 1880, avista: 1786 })]),
    ])
    expect(t).toEqual({ total: 4280, avista: 4066, parcial: false, calculando: false, pecas: 3 })
  })

  it('linha sem valor (erro ou sem estimativa) deixa o total "a partir de"', () => {
    const t = somarResumo([amb(1, 2, [linha({ valor: 500, avista: 475 }), linha({ aviso: 'sem preço' })])])
    expect(t.total).toBe(500)
    expect(t.parcial).toBe(true)
  })

  it('linha calculando não marca "a partir de" — marca calculando', () => {
    const t = somarResumo([amb(1, 1, [linha({ calculando: true })])])
    expect(t).toMatchObject({ total: 0, parcial: false, calculando: true })
  })

  it('nada preenchido soma zero', () => {
    expect(somarResumo([amb(1, 0, [])])).toEqual({ total: 0, avista: 0, parcial: false, calculando: false, pecas: 0 })
  })

  it('subtotal do ambiente: soma o que tem valor; sem nenhum, não há número', () => {
    expect(subtotalAmbiente(amb(1, 2, [linha({ valor: 0.1 }), linha({ valor: 0.2 }), linha({ aviso: 'x' })]))).toBe(0.3)
    expect(subtotalAmbiente(amb(1, 1, [linha({ calculando: true })]))).toBeNull()
  })
})
