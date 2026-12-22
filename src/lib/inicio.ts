/**
 * Números e listas da tela inicial — sem React, para ter teste.
 *
 * A unidade é o PEDIDO (`agruparPedidos`), a mesma da lista de Orçamentos e do
 * Semanário: um pedido de 5 persianas é 1 orçamento aqui, não 5.
 */
import type { Orcamento } from '@/lib/supabase'
import { ehVenda } from '@/lib/analises/venda'
import { agruparPedidos, type Pedido } from '@/lib/pedidos'

export type Entrega = { pedido: Pedido; dia: string; emDias: number }

/** "2026-12-22" no fuso do navegador (`data_entrega` é coluna `date`, sem hora) */
const diaLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const emUTC = (dia: string) => Date.parse(`${dia}T00:00:00Z`)

export function resumoInicio(orcamentos: Orcamento[], agora: Date = new Date()) {
  const hoje = new Date(agora); hoje.setHours(0, 0, 0, 0)
  const semana = new Date(hoje); semana.setDate(semana.getDate() - 6)
  const amanha = new Date(hoje); amanha.setDate(amanha.getDate() + 1)
  const naSemana = (iso: string) => { const d = new Date(iso); return d >= semana && d < amanha }

  const pedidos = agruparPedidos(orcamentos, agora.getTime())

  // Feitos hoje (data de criação): o selo do cartão Orçamento
  const feitosHoje = agruparPedidos(orcamentos.filter(o => new Date(o.created_at) >= hoje), agora.getTime()).length

  // Para resolver: sem venda e sem desfecho registrado, dos últimos 7 dias; maiores primeiro
  const esperando = pedidos
    .filter(p => p.status === 'sem-resposta' && p.itens.some(o => !o.desfecho) && naSemana(p.data))
    .sort((a, b) => b.total - a.total || new Date(a.data).getTime() - new Date(b.data).getTime())

  // Entregas marcadas de hoje em diante. As passadas ficam de fora: o banco não
  // guarda se a entrega aconteceu, então "atrasada" seria chute.
  const hojeDia = diaLocal(agora)
  const entregas: Entrega[] = pedidos.flatMap(p => {
    const dias = p.itens.filter(ehVenda).map(o => o.data_entrega?.slice(0, 10))
      .filter((d): d is string => !!d && d >= hojeDia).sort()
    return dias.length
      ? [{ pedido: p, dia: dias[0], emDias: Math.round((emUTC(dias[0]) - emUTC(hojeDia)) / 86_400_000) }]
      : []
  }).sort((a, b) => a.dia.localeCompare(b.dia))

  return {
    feitosHoje,
    esperando,
    /** todos sem venda, de qualquer data — o número do filtro "Sem resposta" da lista */
    semRespostaTotal: pedidos.filter(p => p.status === 'sem-resposta').length,
    entregas,
  }
}
