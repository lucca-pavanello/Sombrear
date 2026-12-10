import { describe, it, expect } from 'vitest'
import type { Orcamento } from '../supabase'
import { agruparPedidos, filtrarPedidos, contarPorStatus, ordenarPedidos, rotuloStatus } from '../pedidos'

const AGORA = new Date('2026-12-10T12:00:00Z').getTime()
const diasAtras = (d: number) => new Date(AGORA - d * 86_400_000 - 1000).toISOString()

let n = 0
const o = (p: Partial<Orcamento> = {}): Orcamento => ({
  id: `id${++n}`, created_at: diasAtras(1), responsavel: 'Stella', cliente: 'Maria Silva',
  modelo: 'Rolô', tecido: 'Blackout Branco', quantidade: 1, valor_venda: 100, instalacao: 0, ...p,
})

describe('agruparPedidos', () => {
  it('itens com o mesmo pedido_id viram uma linha; soltos ficam sozinhos', () => {
    const pedidos = agruparPedidos([
      o({ pedido_id: 'P1', valor_venda: 100, instalacao: 20 }),
      o({ pedido_id: 'P1', valor_venda: 50 }),
      o({ valor_venda: 70 }),
    ], AGORA)
    expect(pedidos).toHaveLength(2)
    const p1 = pedidos.find(p => p.chave === 'P1')!
    expect(p1.itens).toHaveLength(2)
    expect(p1.total).toBe(170)
  })

  it('o total usa receita(): valor_cobrado manda quando existe', () => {
    const [p] = agruparPedidos([
      o({ pedido_id: 'P', valor_venda: 100, instalacao: 20, valor_cobrado: 90 }),
      o({ pedido_id: 'P', valor_venda: 50 }),
    ], AGORA)
    expect(p.total).toBe(140)
  })

  it('ignora o QA_HARNESS', () => {
    expect(agruparPedidos([o({ cliente: 'QA_HARNESS' }), o()], AGORA)).toHaveLength(1)
  })

  it('status vem de ehVenda: qualquer item fechado fecha o pedido', () => {
    const pedidos = agruparPedidos([
      o({ pedido_id: 'A', fechado: true, custo_tecido: 40 }),
      o({ pedido_id: 'A' }),
      o({ pedido_id: 'A' }),
      o({ pedido_id: 'B', desfecho: 'perdido' }),
    ], AGORA)
    const a = pedidos.find(p => p.chave === 'A')!
    const b = pedidos.find(p => p.chave === 'B')!
    expect(a.status).toBe('fechado')
    expect(a.fechados).toBe(1)
    expect(rotuloStatus(a)).toBe('Fechado · 1 de 3')
    // desfecho do Acompanhar não conta: o fechamento é só pelo Semanário
    expect(b.status).toBe('sem-resposta')
    expect(rotuloStatus(b)).toBe('Sem resposta')
  })

  it('pega cliente e telefone do primeiro item que tiver', () => {
    const [p] = agruparPedidos([
      o({ pedido_id: 'P', cliente: '', telefone: null, created_at: diasAtras(3) }),
      o({ pedido_id: 'P', cliente: 'João', telefone: '17996578816', created_at: diasAtras(2) }),
    ], AGORA)
    expect(p.cliente).toBe('João')
    expect(p.telefone).toBe('17996578816')
  })

  it('data = do item mais recente; data_pedido do Semanário vale mais que a criação', () => {
    const [p] = agruparPedidos([
      o({ pedido_id: 'P', created_at: diasAtras(20) }),
      o({ pedido_id: 'P', created_at: diasAtras(8) }),
    ], AGORA)
    expect(p.dias).toBe(8)
    const [q] = agruparPedidos([o({ created_at: diasAtras(30), data_pedido: '2026-12-08' })], AGORA)
    expect(q.data).toBe('2026-12-08T12:00:00-03:00')
  })

  it('semCusto: item vendido sem custo lançado', () => {
    const pedidos = agruparPedidos([
      o({ pedido_id: 'X', fechado: true, custo_tecido: 0 }),
      o({ pedido_id: 'Y', fechado: true, custo_tecido: 50 }),
      o({ pedido_id: 'Z' }),
    ], AGORA)
    expect(pedidos.find(p => p.chave === 'X')!.semCusto).toBe(true)
    expect(pedidos.find(p => p.chave === 'Y')!.semCusto).toBe(false)
    expect(pedidos.find(p => p.chave === 'Z')!.semCusto).toBe(false)
  })

  it('vem do mais recente para o mais antigo', () => {
    const pedidos = agruparPedidos([
      o({ cliente: 'Velho', created_at: diasAtras(10) }),
      o({ cliente: 'Novo', created_at: diasAtras(1) }),
    ], AGORA)
    expect(pedidos.map(p => p.cliente)).toEqual(['Novo', 'Velho'])
  })
})

describe('filtrar, contar e ordenar', () => {
  const pedidos = agruparPedidos([
    o({ cliente: 'Márcia Lopes', telefone: '(17) 99657-8816', valor_venda: 500, created_at: diasAtras(2) }),
    o({ cliente: 'João Prado', fechado: true, custo_tecido: 10, valor_venda: 900, created_at: diasAtras(5) }),
    o({ cliente: 'Zé', fechado: true, valor_venda: 100, created_at: diasAtras(9) }),
  ], AGORA)

  it('conta por status', () => {
    expect(contarPorStatus(pedidos)).toEqual({ todos: 3, 'sem-resposta': 1, fechados: 2, 'sem-custo': 1 })
  })

  it('filtra por status', () => {
    expect(filtrarPedidos(pedidos, { status: 'sem-resposta' }).map(p => p.cliente)).toEqual(['Márcia Lopes'])
    expect(filtrarPedidos(pedidos, { status: 'fechados' })).toHaveLength(2)
    expect(filtrarPedidos(pedidos, { status: 'sem-custo' }).map(p => p.cliente)).toEqual(['Zé'])
  })

  it('busca ignora acento e acha por telefone com 3+ dígitos', () => {
    expect(filtrarPedidos(pedidos, { busca: 'marcia' })).toHaveLength(1)
    expect(filtrarPedidos(pedidos, { busca: '99657' })).toHaveLength(1)
    expect(filtrarPedidos(pedidos, { busca: '99' })).toHaveLength(0)
    expect(filtrarPedidos(pedidos, { busca: 'prado', status: 'sem-resposta' })).toHaveLength(0)
  })

  it('ordena por total e por data nos dois sentidos', () => {
    expect(ordenarPedidos(pedidos, { campo: 'total', direcao: 'desc' }).map(p => p.total)).toEqual([900, 500, 100])
    expect(ordenarPedidos(pedidos, { campo: 'total', direcao: 'asc' }).map(p => p.total)).toEqual([100, 500, 900])
    expect(ordenarPedidos(pedidos, { campo: 'data', direcao: 'asc' }).map(p => p.cliente)).toEqual(['Zé', 'João Prado', 'Márcia Lopes'])
  })
})
