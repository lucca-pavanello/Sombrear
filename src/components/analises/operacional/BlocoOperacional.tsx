/**
 * A operação da loja — o que a aba Análise mostrava antes e continua útil, mas não é a
 * história que ela conta agora.
 *
 * Desceu para um bloco recolhido porque o público mudou: quem abre Análise quer saber
 * por que o cliente não fecha, não em que hora do dia o balcão mais usa a calculadora.
 * Quem precisa disso continua tendo, a um clique.
 *
 * Os componentes vieram de `TabAnalises.tsx` sem alteração de comportamento — só saíram
 * de um arquivo de 1111 linhas. O `FaturamentoPreditivo` NÃO veio junto: fazia regressão
 * linear sobre dois meses de fechamento e apresentava o resultado como previsão, com
 * banda de confiança e tudo. Dois pontos não preveem nada.
 */
import { Fragment, useMemo } from 'react'
import type { Orcamento } from '@/lib/supabase'


// ─── Activity Heatmap ───────────────────────────────────────────────────────

const HEAT_LEVELS = [
  'bg-muted/50',
  'bg-primary/20',
  'bg-primary/40',
  'bg-primary/65',
  'bg-primary',
]

type HeatCell = { date: Date; count: number; iso: string }

function PeakHourClock({ data }: { data: Orcamento[] }) {
  const now = new Date()

  const { counts, peakHour, maxCount, total } = useMemo(() => {
    const counts = new Array(24).fill(0) as number[]
    data.forEach(o => {
      if (!o.created_at) return
      const h = new Date(o.created_at).getHours()
      counts[h]++
    })
    const maxCount = Math.max(...counts, 1)
    const peakHour = counts.indexOf(maxCount)
    const total = counts.reduce((s, c) => s + c, 0)
    return { counts, peakHour, maxCount, total }
  }, [data])

  const SIZE = 220
  const CX = SIZE / 2
  const CY = SIZE / 2
  const R_INNER = 58
  const R_MAX_ADD = 44
  const GAP_DEG = 2

  function arcPath(hour: number): string {
    const norm = counts[hour] / maxCount
    const rOuter = R_INNER + norm * R_MAX_ADD + 4
    const startAngle = (hour / 24) * 360 - 90
    const endAngle = startAngle + (360 / 24) - GAP_DEG
    const toRad = (d: number) => (d * Math.PI) / 180
    const x1 = CX + R_INNER * Math.cos(toRad(startAngle))
    const y1 = CY + R_INNER * Math.sin(toRad(startAngle))
    const x2 = CX + rOuter * Math.cos(toRad(startAngle))
    const y2 = CY + rOuter * Math.sin(toRad(startAngle))
    const x3 = CX + rOuter * Math.cos(toRad(endAngle))
    const y3 = CY + rOuter * Math.sin(toRad(endAngle))
    const x4 = CX + R_INNER * Math.cos(toRad(endAngle))
    const y4 = CY + R_INNER * Math.sin(toRad(endAngle))
    return `M ${x1} ${y1} L ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${R_INNER} ${R_INNER} 0 0 0 ${x1} ${y1} Z`
  }

  const currentHour = now.getHours()
  const handAngle = (currentHour / 24) * 360 - 90
  const toRad = (d: number) => (d * Math.PI) / 180
  const handX = CX + (R_INNER + R_MAX_ADD + 12) * Math.cos(toRad(handAngle))
  const handY = CY + (R_INNER + R_MAX_ADD + 12) * Math.sin(toRad(handAngle))

  const labelHours = [0, 6, 12, 18]
  const labelRadius = R_INNER + R_MAX_ADD + 20

  return (
    <div className="superficie p-5 hover:shadow-elevated transition-all duration-200">
      <div className="flex items-baseline justify-between mb-0.5">
        <h3 className="font-display text-sm font-semibold tracking-wide">Horário de pico</h3>
        <span className="text-xs text-muted-foreground">Hora com mais orçamentos criados</span>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">Distribuição de orçamentos por hora do dia</p>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <svg width={SIZE} height={SIZE} viewBox={`-20 -20 ${SIZE + 40} ${SIZE + 40}`} className="shrink-0">
          {/* background ring */}
          <circle cx={CX} cy={CY} r={R_INNER + R_MAX_ADD / 2 + 2} fill="none" stroke="hsl(var(--border))" strokeWidth={R_MAX_ADD + 8} opacity={0.18} />

          {/* arcs */}
          {counts.map((count, hour) => {
            const norm = count / maxCount
            const isPeak = hour === peakHour && count > 0
            return (
              <path
                key={hour}
                d={arcPath(hour)}
                fill={isPeak
                  ? 'hsl(var(--primary))'
                  : `hsl(var(--primary) / ${0.15 + norm * 0.55})`}
                style={isPeak ? { filter: 'drop-shadow(0 0 6px hsl(var(--primary) / 0.7))' } : undefined}
              />
            )
          })}

          {/* current hour hand */}
          <line
            x1={CX + R_INNER * Math.cos(toRad(handAngle))} y1={CY + R_INNER * Math.sin(toRad(handAngle))}
            x2={handX} y2={handY}
            stroke="hsl(var(--muted-foreground))"
            strokeWidth={1.5}
            strokeDasharray="3 3"
            opacity={0.5}
          />

          {/* hour labels */}
          {labelHours.map(h => {
            const angle = (h / 24) * 360 - 90
            const lx = CX + labelRadius * Math.cos(toRad(angle))
            const ly = CY + labelRadius * Math.sin(toRad(angle))
            return (
              <text key={h} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle"
                fontSize={10} fill="hsl(var(--muted-foreground))" fontWeight={500}>
                {h}h
              </text>
            )
          })}

          {/* center text */}
          <text x={CX} y={CY - 10} textAnchor="middle" fontSize={22} fontWeight={700} fill="hsl(var(--foreground))">
            {peakHour}h
          </text>
          <text x={CX} y={CY + 10} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">
            pico
          </text>
          <text x={CX} y={CY + 24} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">
            {total} total
          </text>
        </svg>

        <div className="flex flex-col gap-2 min-w-0 w-full">
          <p className="text-xs text-muted-foreground">Top 5 horários</p>
          {[...Array(24).keys()]
            .sort((a, b) => counts[b] - counts[a])
            .slice(0, 5)
            .map(h => (
              <div key={h} className="flex items-center gap-2">
                <span className="w-8 text-right text-xs font-mono text-muted-foreground shrink-0">{String(h).padStart(2, '0')}h</span>
                <div className="flex-1 h-2 rounded-full bg-muted/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-700"
                    style={{ width: `${(counts[h] / maxCount) * 100}%` }}
                  />
                </div>
                <span className="w-5 text-xs font-semibold tabular-nums text-foreground/70">{counts[h]}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}

function ActivityHeatmap({ data }: { data: Orcamento[] }) {
  const { weeks, totalOrcs, activeDays, months } = useMemo(() => {
    const now = new Date()
    const days: HeatCell[] = []
    for (let i = 364; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      days.push({ date: d, count: 0, iso: d.toISOString().slice(0, 10) })
    }
    data.forEach((o) => {
      const iso = o.created_at.slice(0, 10)
      const cell = days.find((d) => d.iso === iso)
      if (cell) cell.count++
    })
    const firstDow = (days[0].date.getDay() + 6) % 7
    const padded: HeatCell[] = Array.from({ length: firstDow }, (_, i) => ({ date: new Date(0), count: -1, iso: `pad-${i}` }))
    const all: HeatCell[] = [...padded, ...days]
    const ws: HeatCell[][] = []
    for (let i = 0; i < all.length; i += 7) ws.push(all.slice(i, i + 7))
    const monthLabels: { week: number; label: string }[] = []
    let lastMonth = -1
    ws.forEach((week, wi) => {
      const real = week.find(d => d.count >= 0)
      if (real) {
        const m = real.date.getMonth()
        if (m !== lastMonth) { monthLabels.push({ week: wi, label: real.date.toLocaleDateString('pt-BR', { month: 'short' }) }); lastMonth = m }
      }
    })
    return {
      weeks: ws,
      totalOrcs: days.reduce((s, d) => s + Math.max(d.count, 0), 0),
      activeDays: days.filter(d => d.count > 0).length,
      months: monthLabels,
    }
  }, [data])

  function level(count: number) {
    if (count < 0) return 'bg-transparent'
    if (count === 0) return HEAT_LEVELS[0]
    if (count === 1) return HEAT_LEVELS[1]
    if (count <= 3) return HEAT_LEVELS[2]
    if (count <= 6) return HEAT_LEVELS[3]
    return HEAT_LEVELS[4]
  }

  return (
    <div className="superficie p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-display text-sm font-semibold tracking-wide">Atividade — últimos 12 meses</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{totalOrcs} orçamentos em {activeDays} dia{activeDays !== 1 ? 's' : ''} ativo{activeDays !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>menos</span>
          {HEAT_LEVELS.map((c, i) => <div key={i} className={`h-3 w-3 rounded-sm ${c}`} />)}
          <span>mais</span>
        </div>
      </div>
      {/* a grade ocupa o card inteiro; no celular rola para o lado */}
      <div className="relative overflow-x-auto pb-1">
        <div className="grid min-w-[720px] gap-[3px] text-[10px] leading-none text-muted-foreground"
          style={{ gridTemplateColumns: `1.75rem repeat(${weeks.length}, minmax(0, 1fr))` }}>
          <span aria-hidden="true" />
          {weeks.map((_, wi) => {
            const i = months.findIndex(m => m.week === wi)
            // mês que mal começou a grade não cabe antes do próximo: fica sem nome
            const cabe = i >= 0 && (months[i + 1]?.week ?? weeks.length) - wi >= 2
            return <span key={wi} className="h-4 overflow-visible whitespace-nowrap">{cabe ? months[i].label.replace('.', '') : ''}</span>
          })}
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((dia, d) => (
            <Fragment key={dia}>
              <span className="self-center">{dia}</span>
              {weeks.map((week, wi) => {
                const cell = week[d]
                if (!cell) return <span key={wi} aria-hidden="true" />
                return (
                  <div key={wi}
                    title={cell.count >= 0 ? `${cell.date.toLocaleDateString('pt-BR')}: ${cell.count} orçamento${cell.count !== 1 ? 's' : ''}` : ''}
                    className={`aspect-square rounded-[3px] transition-transform duration-100 ${level(cell.count)} ${cell.count > 0 ? 'cursor-default hover:scale-125 hover:ring-1 hover:ring-primary/50' : ''}`} />
                )
              })}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * 12/2026: o bloco recolhido acabou — "vendas por responsável" virou a seção Vendedores e
 * "demanda por modelo" entrou na Rentabilidade. Aqui fica o "quando": hora de pico (segue
 * o período da página) e o mapa de atividade dos últimos 12 meses.
 */
export default function BlocoOperacional({ doPeriodo, todos }: { doPeriodo: Orcamento[]; todos: Orcamento[] }) {
  return (
    <section className="reveal space-y-4">
      <PeakHourClock data={doPeriodo} />
      <ActivityHeatmap data={todos} />
    </section>
  )
}
