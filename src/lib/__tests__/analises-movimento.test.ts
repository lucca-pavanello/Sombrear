import { describe, it, expect } from 'vitest'
import { movimento } from '@/lib/analises/movimento'
import type { Orcamento } from '@/lib/supabase'
import type { CrmLead } from '@/hooks/useAgenteIA'

const venda = (data: string, valor: number) =>
  ({ id: data + valor, fechado: true, status: 'Fechado', data_pedido: data, valor_venda: valor, valor_cobrado: valor, cliente: 'Cliente', quantidade: 1 }) as unknown as Orcamento

describe('movimento', () => {
  const agora = new Date(2026, 11, 11, 15)
  const faixa = { inicio: new Date(2026, 11, 1), fim: new Date(2026, 11, 31, 23, 59) }

  it('mês corrente vai por dia e para em hoje', () => {
    const r = movimento([], [], faixa, agora)
    expect(r.granularidade).toBe('dia')
    expect(r.pontos).toHaveLength(11)
    expect(r.pontos[0].rotulo).toBe('01/12')
  })

  it('data pura cai no dia certo (não no anterior por causa do UTC)', () => {
    const r = movimento([], [venda('2026-12-05', 500)], faixa, agora)
    expect(r.pontos.find(p => p.rotulo === '05/12')?.receita).toBeGreaterThan(0)
    expect(r.pontos.find(p => p.rotulo === '04/12')?.receita).toBe(0)
  })

  it('período longo vira mês', () => {
    const r = movimento([] as CrmLead[], [], { inicio: new Date(2026, 0, 1), fim: new Date(2026, 11, 31) }, agora)
    expect(r.granularidade).toBe('mes')
    expect(r.pontos).toHaveLength(12)
  })
})
