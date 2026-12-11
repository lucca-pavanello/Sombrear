/**
 * O que trava a venda — por que o cliente não fecha.
 *
 * A Amanda etiqueta cada conversa com uma taxonomia fechada (`src/lib/insights/taxonomia.ts`)
 * e aqui só se conta. 12/2026 (Lucca): o mesmo ranking do Agente IA (`RankingEtiquetas`) —
 * barra relativa à maior, laranja forte → fraco pela posição, contagem à direita. O "o que
 * fazer" de cada objeção abre ao clicar na linha, em vez de ocupar a tela.
 *
 * Forma: lista ranqueada, nunca pizza. `objecao_tags` é multi-rótulo — uma conversa pode ter
 * três objeções — então as porcentagens não somam 100 (dito no ⓘ).
 */
import { useState, type ReactNode } from 'react'
import { ShieldAlert, ChevronRight, Info } from 'lucide-react'
import type { LinhaObjecao } from '@/lib/analises'
import { MIN_PARA_PCT } from '@/lib/analises'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { cn } from '@/lib/utils'
import { SecaoAnalise, Delta, intensidadeDaPosicao } from './base'

export default function ParedeObjecoes({
  linhas, analisadas, naoCliente, rotuloComparacao, cobertura,
}: {
  linhas: LinhaObjecao[]
  analisadas: number
  naoCliente: number
  rotuloComparacao: string
  /** a linha "N de M lidas · Ler agora" — mora no cabeçalho desta seção */
  cobertura?: ReactNode
}) {
  const [aberta, setAberta] = useState<string | null>(null)
  const maior = Math.max(1, ...linhas.map((l) => l.n))

  const base = `Base: ${analisadas} conversas de cliente já lidas pela IA`
    + (naoCliente > 0 ? ` (${naoCliente} fora da conta por não serem cliente — fornecedor, engano, conversa interna)` : '')
    + '. Uma conversa pode ter mais de uma objeção, então as porcentagens não somam 100.'
    + (analisadas < MIN_PARA_PCT ? ' Amostra pequena: os números aparecem em contagem, não em porcentagem.' : '')

  return (
    <SecaoAnalise
      icone={ShieldAlert}
      titulo="O que trava a venda"
      direita={
        <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          {cobertura}
          <span className="text-[11px] text-muted-foreground"><InfoTooltip label="" tip={base} /></span>
        </span>
      }
    >
      {linhas.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          {analisadas === 0
            ? 'A IA ainda não leu nenhuma conversa deste período.'
            : 'Nenhuma objeção nas conversas lidas deste período.'}
        </p>
      ) : (
        <div className="divide-y divide-border/50">
          {linhas.map((l, i) => {
            const aberto = aberta === l.objecao.id
            return (
              <div key={l.objecao.id}>
                <button
                  type="button"
                  onClick={() => setAberta(aberto ? null : l.objecao.id)}
                  aria-expanded={aberto}
                  className={cn(
                    'grid w-full grid-cols-[minmax(0,15rem)_1fr_auto] items-center gap-4 rounded-md px-2 py-2.5 text-left transition-colors',
                    'outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60',
                    aberto && 'bg-muted/50',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-transform', aberto && 'rotate-90')} aria-hidden="true" />
                    <span className="truncate text-sm font-medium">{l.objecao.rotulo}</span>
                  </span>
                  <span className="h-2 w-full overflow-hidden rounded-full bg-muted/60" title={`${l.n} de ${analisadas} conversas`}>
                    <span
                      className="block h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${Math.max((l.n / maior) * 100, 3)}%`, opacity: intensidadeDaPosicao(i) }}
                    />
                  </span>
                  <span className="flex items-center gap-2 justify-self-end">
                    {l.delta !== null && Math.abs(l.delta) >= 1 && rotuloComparacao && (
                      <Delta pct={l.delta} rotulo={rotuloComparacao} bom="cair" />
                    )}
                    <span className="w-20 whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                      {l.n}
                      {l.pct !== null && (
                        <span className="text-xs font-normal text-muted-foreground"> · {l.pct.toFixed(0)}%</span>
                      )}
                    </span>
                  </span>
                </button>
                {aberto && (
                  <p className="mb-2 ml-6 mr-2 mt-0.5 flex items-start gap-1.5 border-l-2 border-primary/25 pl-3 text-xs leading-relaxed text-foreground/70">
                    <Info className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {l.objecao.dica}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </SecaoAnalise>
  )
}
