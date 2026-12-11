/**
 * Movimento do período — conversas (barra clara) e faturamento (barra laranja) lado a lado.
 * Faturamento em barra, não linha: venda é rara no dia a dia e a curva inventava um trajeto.
 * Entrou no lugar do funil (12/2026): mostra quando a loja anda, com quase nenhum texto.
 */
import { Activity } from 'lucide-react'
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import ChartTooltip from '@/components/shared/ChartTooltip'
import type { Granularidade, PontoMovimento } from '@/lib/analises'
import { formatCurrency } from '@/lib/utils'
import { SecaoAnalise } from './base'

const POR: Record<Granularidade, string> = { dia: 'por dia', semana: 'por semana', mes: 'por mês' }
const mil = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${v}`)

function Legenda({ cor, rotulo, linha }: { cor: string; rotulo: string; linha?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className={linha ? 'h-0.5 w-3.5 rounded-full' : 'h-2.5 w-2.5 rounded-sm'} style={{ background: cor }} aria-hidden="true" />
      {rotulo}
    </span>
  )
}

export default function Movimento({ pontos, granularidade, resetKey }: {
  pontos: PontoMovimento[]
  granularidade: Granularidade
  resetKey?: number
}) {
  const vazio = pontos.every((p) => p.conversas === 0 && p.receita === 0)

  return (
    <SecaoAnalise
      icone={Activity}
      titulo={`Movimento ${POR[granularidade]}`}
      direita={
        <span className="flex items-center gap-3">
          <Legenda cor="hsl(var(--primary) / 0.28)" rotulo="Conversas" />
          <Legenda cor="hsl(var(--primary))" rotulo="Faturamento" />
        </span>
      }
    >
      {vazio ? (
        <p className="py-6 text-center text-sm text-foreground/50">Nada neste período.</p>
      ) : (
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart key={resetKey} data={pontos} barGap={2} margin={{ top: 8, right: 0, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
              <XAxis dataKey="rotulo" tickLine={false} axisLine={false} dy={4} minTickGap={18}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis yAxisId="c" tickLine={false} axisLine={false} width={36} allowDecimals={false}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis yAxisId="r" orientation="right" tickLine={false} axisLine={false} width={44}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={mil} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.45)' }}
                content={<ChartTooltip formatter={(v, nome) => (nome === 'Faturamento' ? formatCurrency(Number(v)) : String(v))} />} />
              <Bar yAxisId="c" dataKey="conversas" name="Conversas" fill="hsl(var(--primary) / 0.28)"
                radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={600} />
              <Bar yAxisId="r" dataKey="receita" name="Faturamento" fill="hsl(var(--primary))"
                radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={700} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </SecaoAnalise>
  )
}
