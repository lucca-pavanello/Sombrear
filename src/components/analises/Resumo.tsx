/**
 * Resumo — a primeira dobra de Relatórios.
 *
 * Um painel só: à esquerda o faturamento do período em destaque (o número mais forte da
 * página), a frase que resume o período e os outros três números do dinheiro clareando
 * da esquerda para a direita; à direita a curva dos últimos seis meses, com o mês atual
 * marcado. Abaixo, no máximo três observações.
 *
 * Substitui o "Destaque" e a fileira de quatro cards da antiga aba Análises e o card
 * "Faturou / Pedidos / Ticket" da antiga "Por canal" — os três diziam o mesmo número.
 */
import { useId } from 'react'
import { AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import ChartTooltip from '@/components/shared/ChartTooltip'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { formatCurrency, cn } from '@/lib/utils'
import type { ResumoDinheiro, Observacao, MesReceita } from '@/lib/analises'
import { NumeroAnimado, Delta } from './base'

const reais = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${v.toFixed(0)}`)

/** um número secundário: forte → fraco pela posição */
function Mini({ rotulo, valor, formatar, vazio, rodape, i }: {
  rotulo: string
  valor: number | null
  formatar?: (v: number) => string
  vazio?: string
  rodape: React.ReactNode
  i: number
}) {
  return (
    <div className="min-w-0 px-3 py-2.5 text-center first:pl-0 sm:text-left">
      <p className="text-[10px] font-bold uppercase tracking-wider text-foreground/45">{rotulo}</p>
      <p className={cn('mt-0.5 font-display font-bold tabular-nums leading-tight',
        i === 0 ? 'text-xl text-foreground' : i === 1 ? 'text-lg text-foreground/85' : 'text-lg text-foreground/70')}>
        {valor === null ? (vazio ?? '—') : <NumeroAnimado valor={valor} formatar={formatar} />}
      </p>
      <div className="mt-0.5 min-h-[16px] truncate">{rodape}</div>
    </div>
  )
}

export default function Resumo({
  manchete, observacoes, dinheiro, rotuloComparacao, rotuloPeriodo, deltas, porMes, resetKey,
}: {
  manchete: string
  observacoes: Observacao[]
  dinheiro: ResumoDinheiro
  rotuloComparacao: string
  rotuloPeriodo: string
  deltas: { receita: number | null; pedidos: number | null; ticket: number | null }
  porMes: MesReceita[]
  resetKey?: number
}) {
  const gradId = useId().replace(/:/g, '')
  const totalSeisMeses = porMes.reduce((s, m) => s + m.receita, 0)
  const ultimo = porMes[porMes.length - 1]?.mes
  const melhor = porMes.reduce<MesReceita | null>((a, m) => (m.receita > (a?.receita ?? 0) ? m : a), null)

  return (
    <section aria-label="Resumo do período" className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.08] via-card to-card shadow-sm dark:from-primary/[0.13]">
        <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:p-6">
          {/* esquerda: o número forte e os três que clareiam */}
          <div className="flex flex-col justify-between gap-4">
            <div className="text-center sm:text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary/80">
                Faturamento · {rotuloPeriodo.toLowerCase()}
              </p>
              <p className="mt-1 font-display text-4xl font-bold leading-none tracking-tight text-primary sm:text-5xl">
                <NumeroAnimado valor={dinheiro.receita} formatar={formatCurrency} />
              </p>
              <div className="mt-2"><Delta pct={deltas.receita} rotulo={rotuloComparacao} /></div>
              <p className="mt-3 max-w-md text-sm leading-snug text-foreground/65">{manchete}</p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-border/70 border-t border-border/70 pt-1">
              <Mini i={0} rotulo="Pedidos" valor={dinheiro.pedidos}
                rodape={<Delta pct={deltas.pedidos} rotulo={rotuloComparacao} />} />
              <Mini i={1} rotulo="Ticket" valor={dinheiro.ticketPorPedido} formatar={formatCurrency}
                rodape={<Delta pct={deltas.ticket} />} />
              <Mini i={2} rotulo="Margem" valor={dinheiro.margemMedia} formatar={(v) => `${v.toFixed(0)}%`}
                rodape={
                  <span className="text-[11px] text-muted-foreground">
                    {dinheiro.comMargem > 0
                      ? `${dinheiro.comMargem} com custo`
                      : 'sem custo'}
                  </span>
                } />
            </div>
          </div>

          {/* direita: a curva dos seis meses */}
          <div className="flex min-w-0 flex-col rounded-xl border border-border/60 bg-card/80 p-3 sm:p-4">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/50">
                <InfoTooltip label="Últimos 6 meses"
                  tip="Faturamento fechado por mês, pela data da venda. Não segue o período escolhido: é a trajetória. O Semanário começou a registrar vendas em agosto." />
              </p>
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground">{formatCurrency(totalSeisMeses)}</span>
                {melhor && melhor.receita > 0 && <> · melhor: {melhor.rotulo}</>}
              </p>
            </div>
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart key={resetKey} data={porMes} margin={{ top: 14, right: 10, bottom: 0, left: -6 }}>
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
                  <XAxis dataKey="rotulo" tickLine={false} axisLine={false} dy={4}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tickLine={false} axisLine={false} width={38}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={reais} />
                  <Tooltip cursor={{ stroke: 'hsl(var(--primary))', strokeOpacity: 0.3 }}
                    content={<ChartTooltip formatter={(v) => formatCurrency(Number(v))} />} />
                  <Area type="monotone" dataKey="receita" name="Faturamento"
                    stroke="hsl(var(--primary))" strokeWidth={2.5} fill={`url(#${gradId})`}
                    isAnimationActive animationDuration={700} animationEasing="ease-out"
                    activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                    dot={(p: { cx?: number; cy?: number; payload?: MesReceita; index?: number }) => {
                      const atual = p.payload?.mes === ultimo
                      return (
                        <circle key={`d${p.index}`} cx={p.cx} cy={p.cy} r={atual ? 5 : 3}
                          fill={atual ? 'hsl(var(--primary))' : 'hsl(var(--card))'}
                          stroke="hsl(var(--primary))" strokeWidth={2} />
                      )
                    }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {observacoes.length > 0 && (
        <ul className={cn('grid gap-3', observacoes.length >= 3 ? 'md:grid-cols-3' : observacoes.length === 2 ? 'md:grid-cols-2' : '')}>
          {observacoes.slice(0, 3).map((o) => {
            const Icone = o.tom === 'atencao' ? AlertTriangle : o.tom === 'bom' ? CheckCircle2 : Lightbulb
            return (
              <li key={o.texto}
                className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
                <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                  o.tom === 'atencao' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : o.tom === 'bom' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-primary/10 text-primary')}>
                  <Icone className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-[13px] leading-snug text-foreground/75">
                  {o.texto.charAt(0).toUpperCase() + o.texto.slice(1)}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
