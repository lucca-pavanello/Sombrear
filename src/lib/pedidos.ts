/**
 * Lógica pura da lista de pedidos (sub-aba "Orçamentos").
 *
 * A unidade é o PEDIDO: linhas de `orcamentos` com a mesma `chavePedido` viram
 * uma linha só (mesma regra do Semanário). O status vem do Semanário, que é
 * onde a venda se fecha: qualquer item com `ehVenda` torna o pedido Fechado;
 * nenhum, e o pedido está Sem resposta. Sem React aqui, para ter teste.
 */
import type { Orcamento } from '@/lib/supabase'
import { chavePedido, dataVenda, ehTeste, ehVenda, receita } from '@/lib/analises/venda'
import { diasDesde } from '@/lib/desfecho'

export type StatusPedido = 'sem-resposta' | 'fechado'
/** 'sem-custo' = fechados com algum item vendido sem custo lançado (filtro só do admin) */
export type FiltroStatus = 'todos' | 'sem-resposta' | 'fechados' | 'sem-custo'
export type OrdemPedidos = { campo: 'data' | 'total'; direcao: 'desc' | 'asc' }

export type Pedido = {
  chave: string
  /** itens do pedido, do mais antigo ao mais novo */
  itens: Orcamento[]
  cliente: string
  telefone: string
  /** soma de `receita()` dos itens — o que o cliente paga */
  total: number
  /** data do pedido (a do Semanário quando houver; senão, a de criação) do item mais recente */
  data: string
  /** dias desde `data` */
  dias: number
  status: StatusPedido
  /** quantos itens já viraram venda */
  fechados: number
  /** algum item vendido sem custo lançado */
  semCusto: boolean
}

const quando = (iso: string) => new Date(iso).getTime()

export function agruparPedidos(linhas: Orcamento[], agora: number = Date.now()): Pedido[] {
  const grupos = new Map<string, Orcamento[]>()
  for (const o of linhas) {
    if (ehTeste(o)) continue
    const k = chavePedido(o)
    const arr = grupos.get(k)
    if (arr) arr.push(o)
    else grupos.set(k, [o])
  }
  const pedidos: Pedido[] = []
  for (const [chave, itens] of grupos) {
    itens.sort((a, b) => quando(a.created_at) - quando(b.created_at))
    const data = itens.map(dataVenda).reduce((m, d) => (quando(d) > quando(m) ? d : m))
    const vendidos = itens.filter(ehVenda)
    pedidos.push({
      chave,
      itens,
      cliente: itens.find(o => o.cliente?.trim())?.cliente?.trim() ?? '',
      telefone: itens.find(o => o.telefone?.trim())?.telefone?.trim() ?? '',
      total: itens.reduce((s, o) => s + receita(o), 0),
      data,
      dias: diasDesde(data, agora),
      status: vendidos.length > 0 ? 'fechado' : 'sem-resposta',
      fechados: vendidos.length,
      semCusto: vendidos.some(o => !o.custo_tecido),
    })
  }
  return ordenarPedidos(pedidos, { campo: 'data', direcao: 'desc' })
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function passaStatus(p: Pedido, status: FiltroStatus): boolean {
  if (status === 'sem-resposta') return p.status === 'sem-resposta'
  if (status === 'fechados') return p.status === 'fechado'
  if (status === 'sem-custo') return p.status === 'fechado' && p.semCusto
  return true
}

/** Busca por cliente (sem acento) ou telefone (3+ dígitos). */
function passaBusca(p: Pedido, busca: string): boolean {
  const termo = semAcento(busca.trim())
  if (!termo) return true
  if (semAcento(p.cliente).includes(termo)) return true
  const digitos = busca.replace(/\D/g, '')
  return digitos.length >= 3 && p.itens.some(o => (o.telefone ?? '').replace(/\D/g, '').includes(digitos))
}

export function filtrarPedidos(
  pedidos: Pedido[],
  { status = 'todos', busca = '' }: { status?: FiltroStatus; busca?: string },
): Pedido[] {
  return pedidos.filter(p => passaStatus(p, status) && passaBusca(p, busca))
}

export function contarPorStatus(pedidos: Pedido[]): Record<FiltroStatus, number> {
  const r: Record<FiltroStatus, number> = { todos: pedidos.length, 'sem-resposta': 0, fechados: 0, 'sem-custo': 0 }
  for (const p of pedidos) {
    if (p.status === 'fechado') {
      r.fechados++
      if (p.semCusto) r['sem-custo']++
    } else r['sem-resposta']++
  }
  return r
}

export function ordenarPedidos(pedidos: Pedido[], { campo, direcao }: OrdemPedidos): Pedido[] {
  const sinal = direcao === 'desc' ? -1 : 1
  return [...pedidos].sort((a, b) => {
    const d = campo === 'total' ? a.total - b.total : quando(a.data) - quando(b.data)
    return sinal * d || quando(b.data) - quando(a.data)
  })
}

/** Texto do selo: "Sem resposta", "Fechado" ou "Fechado · 2 de 3" quando só parte virou venda. */
export function rotuloStatus(p: Pick<Pedido, 'status' | 'fechados' | 'itens'>): string {
  if (p.status === 'sem-resposta') return 'Sem resposta'
  return p.fechados < p.itens.length ? `Fechado · ${p.fechados} de ${p.itens.length}` : 'Fechado'
}
