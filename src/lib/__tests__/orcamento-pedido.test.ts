import { describe, expect, it } from 'vitest'
import { linhasDoOrcamento, precisaDePedido } from '../orcamentoCompleto'
import { chavePedido, ehTeste } from '../analises/venda'

const persiana = (nMedidas: number) => ({ medidas: Array.from({ length: nMedidas }, () => ({})) })

describe('orçamento completo vira um pedido só', () => {
  it('conta uma linha por persiana, não por medida (o n8n soma as medidas do grupo)', () => {
    expect(linhasDoOrcamento([{ persianas: [persiana(3)] }])).toBe(1)
    expect(linhasDoOrcamento([{ persianas: [persiana(1), persiana(2)] }, { persianas: [persiana(1)] }])).toBe(3)
  })

  it('uma persiana com várias medidas não cria pedido; duas persianas criam', () => {
    expect(precisaDePedido([{ persianas: [persiana(4)] }])).toBe(false)
    expect(precisaDePedido([{ persianas: [persiana(1)] }, { persianas: [persiana(1)] }])).toBe(true)
  })

  it('persiana sem medida não conta', () => {
    expect(precisaDePedido([{ persianas: [persiana(1), persiana(0)] }])).toBe(false)
  })

  it('linhas com o mesmo pedido_id agrupam na mesma chave', () => {
    const a = { id: 'l1', pedido_id: 'p1' }
    const b = { id: 'l2', pedido_id: 'p1' }
    expect(chavePedido(a)).toBe(chavePedido(b))
  })
})

describe('ehTeste — o que nunca é orçamento de cliente', () => {
  it('harness de QA', () => {
    expect(ehTeste({ cliente: 'QA_HARNESS', fonte: 'planilha' })).toBe(true)
  })

  it('testes de custo antigos (fonte supervisor-custo)', () => {
    expect(ehTeste({ cliente: 'Maria', fonte: 'supervisor-custo' })).toBe(true)
  })

  it('orçamento real do Calcular, do Semanário ou sem fonte passa', () => {
    expect(ehTeste({ cliente: 'Maria', fonte: 'planilha' })).toBe(false)
    expect(ehTeste({ cliente: 'Maria', fonte: 'fechamento' })).toBe(false)
    expect(ehTeste({ cliente: 'Maria', fonte: null })).toBe(false)
    expect(ehTeste({ cliente: 'Maria' })).toBe(false)
  })
})
