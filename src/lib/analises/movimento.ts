/**
 * Movimento do período: conversas e faturamento lado a lado no tempo.
 *
 * Substituiu o funil na página de Relatórios (12/2026). A granularidade acompanha o
 * tamanho do período: até ~2 meses vai por dia, até ~7 meses por semana, acima disso
 * por mês — assim "Este mês" mostra o dia a dia e "Tudo" não vira 400 barras.
 */
import type { Orcamento } from '@/lib/supabase'
import { type CrmLead, isLeadHistorico } from '@/hooks/useAgenteIA'
import type { Intervalo } from '@/lib/periodos'
import { dataAtividade, dataVenda, ehTeste, ehVenda, noPeriodo, receita } from './base'

export type Granularidade = 'dia' | 'semana' | 'mes'
export type PontoMovimento = { chave: string; rotulo: string; conversas: number; receita: number }

const DIA = 86_400_000
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dois = (n: number) => String(n).padStart(2, '0')

/** "2026-12-05" sozinho é meia-noite UTC (dia 4 às 21h no Brasil): data pura vira data local */
function lerData(iso: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [a, m, d] = iso.split('-').map(Number)
    return new Date(a, m - 1, d)
  }
  return new Date(iso)
}

function inicioDoBalde(d: Date, g: Granularidade): Date {
  if (g === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1)
  const dia = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (g === 'semana') dia.setDate(dia.getDate() - ((dia.getDay() + 6) % 7)) // segunda-feira
  return dia
}

function avancar(d: Date, g: Granularidade): Date {
  if (g === 'mes') return new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (g === 'semana' ? 7 : 1))
}

const chaveDe = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
const rotuloDe = (d: Date, g: Granularidade) =>
  g === 'mes' ? `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}` : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`

export function movimento(
  leads: CrmLead[],
  orcamentos: Orcamento[],
  faixa: Intervalo | null,
  agora = new Date(),
): { granularidade: Granularidade; pontos: PontoMovimento[] } {
  const conversas = leads.filter((l) => !isLeadHistorico(l) && noPeriodo(dataAtividade(l), faixa))
  const vendas = orcamentos.filter((o) => ehVenda(o) && !ehTeste(o) && noPeriodo(dataVenda(o), faixa))

  // sem faixa ("Tudo"): começa no primeiro registro
  const datas = [...conversas.map((l) => dataAtividade(l)), ...vendas.map((o) => dataVenda(o))]
    .filter(Boolean).map((s) => lerData(s).getTime()).filter((t) => !Number.isNaN(t))
  const inicio = faixa?.inicio ?? (datas.length ? new Date(Math.min(...datas)) : agora)
  // não desenha o futuro: "Este mês" para em hoje
  const fim = new Date(Math.min((faixa?.fim ?? agora).getTime(), agora.getTime()))

  const dias = Math.max(1, (fim.getTime() - inicio.getTime()) / DIA)
  const granularidade: Granularidade = dias <= 62 ? 'dia' : dias <= 210 ? 'semana' : 'mes'

  const pontos: PontoMovimento[] = []
  const indice = new Map<string, PontoMovimento>()
  for (let d = inicioDoBalde(inicio, granularidade); d <= fim; d = avancar(d, granularidade)) {
    const p = { chave: chaveDe(d), rotulo: rotuloDe(d, granularidade), conversas: 0, receita: 0 }
    pontos.push(p)
    indice.set(p.chave, p)
  }
  const balde = (iso: string) => indice.get(chaveDe(inicioDoBalde(lerData(iso), granularidade)))
  for (const l of conversas) { const p = balde(dataAtividade(l)); if (p) p.conversas++ }
  for (const o of vendas) { const p = balde(dataVenda(o)); if (p) p.receita += receita(o) }

  return { granularidade, pontos }
}
