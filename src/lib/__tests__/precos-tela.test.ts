import { describe, it, expect } from 'vitest'
import {
  ABAS_PRECOS, abasEmGrupos, camposAlterados, fraseDaAba, lerNumero, lerParametro, nomeValorCortina,
  numeroParaCampo, separarValoresCortina, tecidosSemModelo, validarNumero, valorMaisComum,
} from '../precos/telaPrecos'

describe('abas da Tabela de Preços', () => {
  it('mantém os mesmos ids de antes (links ?secao= continuam valendo)', () => {
    expect(ABAS_PRECOS.map(a => a.id).sort()).toEqual([
      'artigos', 'bandos', 'barra', 'colocacao', 'cortinas', 'custos', 'ferragens', 'ia',
      'motor', 'parametros', 'ph50', 'promocoes', 'tecidos',
    ])
  })

  it('agrupa na ordem do uso, com Tecidos antes de Promoções', () => {
    const g = abasEmGrupos()
    expect(g.map(x => x.grupo)).toEqual(['Dia a dia', 'Persianas', 'Acabamento e serviço', 'Cortinas', 'Regras da loja'])
    expect(g[0].abas.map(a => a.id)).toEqual(['ia', 'tecidos', 'promocoes'])
    expect(g[1].abas.map(a => a.label)).toEqual(['PV e PH 25mm', 'PH 50mm', 'Ferragens', 'Motorizado'])
  })

  it('esconde a aba que o filtro tira sem deixar grupo vazio', () => {
    const g = abasEmGrupos(id => id !== 'custos')
    expect(g[g.length - 1].abas.map(a => a.id)).toEqual(['parametros'])
  })
})

describe('número digitado', () => {
  it.each([
    ['45,5', 45.5], ['45.5', 45.5], ['1.234,56', 1234.56], ['R$ 1.500', 1500], ['12.000', 12000],
    ['0,075', 0.075], ['0.075', 0.075], ['2,8', 2.8], [' 7 ', 7], ['1.06', 1.06], [3, 3],
  ])('"%s" vira %s', (entrada, esperado) => {
    expect(lerNumero(entrada)).toBeCloseTo(esperado as number, 6)
  })

  it('vazio é null e texto é NaN', () => {
    expect(lerNumero('')).toBeNull()
    expect(lerNumero('   ')).toBeNull()
    expect(lerNumero(null)).toBeNull()
    expect(lerNumero('abc')).toBeNaN()
    expect(lerNumero('4,5,6')).toBeNaN()
  })

  it('campo de edição mostra vírgula', () => {
    expect(numeroParaCampo(45.5)).toBe('45,5')
    expect(numeroParaCampo(2.8)).toBe('2,8')
    expect(numeroParaCampo(40)).toBe('40')
    expect(numeroParaCampo(null)).toBe('')
  })
})

describe('validação ao salvar', () => {
  it('preço vazio ou zero não grava', () => {
    expect(validarNumero('', 'preco')).toEqual({ ok: false, erro: 'Falta o valor' })
    expect(validarNumero('0', 'preco')).toEqual({ ok: false, erro: 'O valor precisa ser maior que zero' })
    expect(validarNumero('0,00', 'preco').ok).toBe(false)
    expect(validarNumero('45,90', 'preco')).toEqual({ ok: true, valor: 45.9 })
  })

  it('número comum aceita zero mas não vazio', () => {
    expect(validarNumero('0', 'numero')).toEqual({ ok: true, valor: 0 })
    expect(validarNumero('', 'numero')).toEqual({ ok: false, erro: 'Falta o valor' })
  })

  it('opcional vazio grava vazio', () => {
    expect(validarNumero('', 'opcional')).toEqual({ ok: true, valor: null })
  })

  it('texto que não é número é recusado', () => {
    expect(validarNumero('quarenta', 'preco')).toEqual({ ok: false, erro: 'Número inválido' })
  })
})

describe('frase "o cliente paga" segue o motor (simulador.ts)', () => {
  const param = lerParametro([
    { chave: 'markup_venda', valor: 2.8 }, { chave: 'taxa_parcelamento', valor: 1.06 },
    { chave: 'markup_venda_pv_ph', valor: 1.8 }, { chave: 'markup_venda_ph50', valor: 1.95 },
    { chave: 'taxa_ph50', valor: 1.07 }, { chave: 'markup_motorizacao', valor: 2.24 },
    { chave: 'markup_acabamento', valor: 2.2 },
  ])

  it('tecido e ferragem: margem de venda e taxa duas vezes', () => {
    expect(fraseDaAba('tecidos', param)?.clientePaga).toContain('× 2,8 (margem) × 1,06 × 1,06')
    expect(fraseDaAba('ferragens', param)?.clientePaga).toContain('× 2,8 (margem) × 1,06 × 1,06')
  })

  it('PV/PH, PH 50, motorizado e acabamento usam a margem própria', () => {
    expect(fraseDaAba('artigos', param)?.clientePaga).toContain('× 1,8 (margem) × 1,06 × 1,06')
    expect(fraseDaAba('ph50', param)?.clientePaga).toContain('× 1,95 (margem) × 1,07 (taxa própria, uma vez só)')
    expect(fraseDaAba('motor', param)?.clientePaga).toContain('× 2,24 (margem), sem a taxa')
    expect(fraseDaAba('bandos', param)?.clientePaga).toContain('× 2,2 (margem)')
    expect(fraseDaAba('barra', param)?.clientePaga).toContain('× 2,2 (margem)')
  })

  it('sem o parâmetro no banco, usa o mesmo padrão do motor', () => {
    expect(fraseDaAba('tecidos', lerParametro([]))?.clientePaga).toContain('× 2,8 (margem) × 1,06 × 1,06')
  })

  it('instalação e cortinas não levam margem', () => {
    expect(fraseDaAba('colocacao', param)?.clientePaga).toBe('este valor, sem margem.')
    expect(fraseDaAba('cortinas', param)?.oQueE).toContain('já são o preço do cliente')
    expect(fraseDaAba('cortinas', param).clientePaga).toBe('o valor da tabela, sem passar por margem.')
    expect(fraseDaAba('ia', param).clientePaga).toBeUndefined()
  })
})

describe('tecidos sem modelo', () => {
  it('lista cada nome uma vez, só os sem vínculo', () => {
    const tecidos = [{ nome: 'BK MIAMI CREME' }, { nome: 'BK MIAMI CREME' }, { nome: 'SCREEN 3%' }, { nome: 'DOUBLE PRETO\t' }]
    const vinc = [{ tecido_nome: 'SCREEN 3%' }]
    expect(tecidosSemModelo(tecidos, vinc)).toEqual(['BK MIAMI CREME', 'DOUBLE PRETO\t'])
  })
})

describe('valores de cortina', () => {
  it('separa preços, regras de corte e o que o motor não lê', () => {
    const r = separarValoresCortina([
      { chave: 'fator_wave_regular' }, { chave: 'mo_valor' }, { chave: 'chave_antiga' }, { chave: 'preco_colocacao' },
    ])
    expect(r.precos.map(x => x.chave)).toEqual(['mo_valor', 'preco_colocacao'])
    expect(r.regras.map(x => x.chave)).toEqual(['fator_wave_regular'])
    expect(r.guardados.map(x => x.chave)).toEqual(['chave_antiga'])
  })

  it('nome de loja no lugar da chave', () => {
    expect(nomeValorCortina('mo_valor')).toBe('Mão de obra (por faixa de metros)')
    expect(nomeValorCortina('xyz_abc', 'Algo')).toBe('Algo')
    expect(nomeValorCortina('xyz_abc', null)).toBe('xyz abc')
  })
})

describe('histórico mostra só o que mudou', () => {
  it('ignora campos iguais (inclusive "45.5" vs 45.5)', () => {
    expect(camposAlterados(
      { nome: 'SCREEN', tipo: 'blackout', largura: 1.6, preco: 40 },
      { nome: 'SCREEN', tipo: 'blackout', largura: '1.6', preco: 45 },
    )).toEqual([{ campo: 'preco', antes: 40, depois: 45 }])
  })
})

describe('valor mais comum', () => {
  it('resume a lista da parceira', () => {
    expect(valorMaisComum([1.4, 1.4, 1.2, 1.4, 1.45])).toEqual({ valor: 1.4, vezes: 3 })
    expect(valorMaisComum([])).toBeNull()
  })
})
