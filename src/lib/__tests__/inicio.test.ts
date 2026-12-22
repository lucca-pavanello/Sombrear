import { describe, expect, it } from 'vitest'
import type { Orcamento } from '@/lib/supabase'
import { resumoInicio } from '@/lib/inicio'

const AGORA = new Date(2026, 11, 22, 15, 0)
const em = (dias: number, hora = 10) => new Date(2026, 11, 22 - dias, hora).toISOString()
let n = 0
const orc = (x: Partial<Orcamento>): Orcamento =>
  ({ id: `o${n++}`, created_at: em(0), responsavel: 'Stella', cliente: 'Ana', modelo: 'Rolo', tecido: 'BK', quantidade: 1, valor_venda: 100, ...x }) as Orcamento

describe('resumo da tela inicial', () => {
  it('conta pedido, não item', () => {
    const r = resumoInicio([orc({ pedido_id: 'p' }), orc({ pedido_id: 'p' }), orc({})], AGORA)
    expect(r.feitosHoje).toBe(2)
    expect(r.esperando).toHaveLength(2)
  })
  it('sem resposta: 7 dias, sem venda nem desfecho, maior primeiro', () => {
    const r = resumoInicio([
      orc({ cliente: 'menor', valor_venda: 50, created_at: em(6) }),
      orc({ cliente: 'maior', valor_venda: 900, created_at: em(2) }),
      orc({ cliente: 'velho', created_at: em(7) }),
      orc({ cliente: 'sumiu', desfecho: 'sumiu' }),
      orc({ cliente: 'vendido', fechado: true }),
    ], AGORA)
    expect(r.esperando.map(p => p.cliente)).toEqual(['maior', 'menor'])
    expect(r.semRespostaTotal).toBe(4)
  })
  it('entregas: só vendas, de hoje em diante, a mais próxima primeiro', () => {
    const r = resumoInicio([
      orc({ cliente: 'b', fechado: true, data_entrega: '2026-12-28' }),
      orc({ cliente: 'a', fechado: true, data_entrega: '2026-12-22' }),
      orc({ cliente: 'passada', fechado: true, data_entrega: '2026-12-21' }),
      orc({ cliente: 'sem venda', data_entrega: '2026-12-23' }),
    ], AGORA)
    expect(r.entregas.map(e => [e.pedido.cliente, e.emDias])).toEqual([['a', 0], ['b', 6]])
  })
})
