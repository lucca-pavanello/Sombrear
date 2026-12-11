/**
 * O caminho até a venda, desenhado como funil de verdade: uma faixa que afina da esquerda
 * para a direita, com a altura de cada etapa proporcional à maior e o laranja clareando.
 * Em cima de cada etapa o número; nas emendas, quantos % seguiram; embaixo, a conversão
 * de ponta a ponta.
 *
 * As etapas vêm de bases diferentes e a tela diz isso (no ⓘ): conversa e orçamento saem
 * do CRM da Amanda, venda sai do Semanário. Por isso a última etapa pode ser MAIOR que a
 * do meio — é venda de balcão, que entrou sem passar pelo WhatsApp.
 */
import { useId } from 'react'
import { GitBranch } from 'lucide-react'
import type { Funil } from '@/lib/analises'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { cn } from '@/lib/utils'
import { SecaoAnalise, NumeroAnimado, useVisivel } from './base'

/** altura mínima da faixa (em fração da maior): etapa pequena continua visível */
const MINIMO = 0.14

/** a faixa: pontos no centro de cada etapa, curvas suaves entre eles */
function caminho(alturas: number[]): string {
  const n = alturas.length
  const pts = [
    { x: 0, h: alturas[0] },
    ...alturas.map((h, i) => ({ x: ((i + 0.5) / n) * 100, h })),
    { x: 100, h: alturas[n - 1] },
  ]
  const topo = (h: number) => 50 - h * 50
  const base = (h: number) => 50 + h * 50
  let d = `M ${pts[0].x} ${topo(pts[0].h)}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], m = (a.x + b.x) / 2
    d += ` C ${m} ${topo(a.h)}, ${m} ${topo(b.h)}, ${b.x} ${topo(b.h)}`
  }
  d += ` L 100 ${base(pts[pts.length - 1].h)}`
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i + 1], b = pts[i], m = (a.x + b.x) / 2
    d += ` C ${m} ${base(a.h)}, ${m} ${base(b.h)}, ${b.x} ${base(b.h)}`
  }
  return d + ' Z'
}

const pct = (v: number) => (v < 10 ? v.toFixed(1).replace('.', ',') : v.toFixed(0))

export default function FunilPeriodo({ funil }: { funil: Funil }) {
  const vazio = funil.etapas.every((e) => e.valor === 0)
  const { ref, visivel } = useVisivel<HTMLDivElement>()
  const gradId = useId().replace(/:/g, '')
  const etapas = funil.etapas
  const n = etapas.length
  const primeira = etapas[0]?.valor ?? 0
  const ultima = etapas[n - 1]?.valor ?? 0
  const pontaAPonta = primeira > 0 ? (ultima / primeira) * 100 : null
  const alturas = etapas.map((e) => Math.max(e.fatia, MINIMO))

  return (
    <SecaoAnalise
      icone={GitBranch}
      titulo="Funil"
      direita={
        <span className="text-[11px] text-muted-foreground">
          <InfoTooltip label="de onde vem cada etapa"
            tip={'Conversas e orçamentos saem do WhatsApp da Amanda; os pedidos, do Semanário. '
              + (funil.vendasComTelefone > 0
                ? `${funil.vendasCasadas} de ${funil.vendasComTelefone} vendas com telefone casam com uma conversa — o resto entrou sem passar pela Amanda (balcão), por isso a última etapa pode ser maior que a do meio.`
                : 'Venda de balcão entra sem passar pela Amanda, por isso a última etapa pode ser maior que a do meio.')} />
        </span>
      }
    >
      {vazio ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          Nenhuma conversa e nenhum pedido neste período.
        </p>
      ) : (
        <div ref={ref}>
          {/* número de cada etapa, alinhado com o trecho da faixa embaixo */}
          <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {etapas.map((e, i) => (
              <li key={e.id} className="px-2 text-center">
                <p className={cn('font-display font-bold leading-none tabular-nums',
                  i === 0 ? 'text-4xl text-primary' : i === 1 ? 'text-3xl text-foreground' : 'text-3xl text-foreground/80')}>
                  <NumeroAnimado valor={e.valor} />
                </p>
                <p className="mt-1.5 text-xs font-semibold text-foreground/70">
                  <InfoTooltip label={e.rotulo} tip={e.nota} />
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                  {i === 0 ? '100%' : primeira > 0 ? `${pct((e.valor / primeira) * 100)}% das conversas` : '—'}
                </p>
              </li>
            ))}
          </ol>

          {/* a faixa que afina */}
          <div className="relative mt-4 h-28 sm:h-32">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={1} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                </linearGradient>
              </defs>
              <path d={caminho(alturas)} fill={`url(#${gradId})`}
                className="transition-transform duration-700 ease-out motion-reduce:transition-none"
                style={{ transformOrigin: '0 50%', transform: `scaleX(${visivel ? 1 : 0})` }} />
            </svg>
            {/* emendas: quantos % seguiram de uma etapa para a outra */}
            {etapas.slice(1).map((e, i) => e.passagem !== null && (
              <span key={e.id}
                className="absolute top-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold tabular-nums text-foreground/80 shadow-sm"
                style={{ left: `${((i + 1) / n) * 100}%` }}>
                {pct(e.passagem)}% seguiram
              </span>
            ))}
          </div>

          {pontaAPonta !== null && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              De cada 100 conversas, <span className="font-semibold tabular-nums text-foreground">{pct(pontaAPonta)}</span> viram pedido.
            </p>
          )}
        </div>
      )}
    </SecaoAnalise>
  )
}
