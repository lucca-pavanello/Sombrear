/**
 * Produtos — o que pedem × o que fecha.
 *
 * 12/2026 (Lucca): virou o mesmo ranking do Agente IA (`RankingEtiquetas`) — uma linha por
 * produto, a barra é a fatia das conversas (relativa à maior, forte → fraca pela posição)
 * e à direita "N conversas · R$ receita". Antes eram duas barras por produto (procura e
 * receita em participação), e a leitura pedia legenda e explicação.
 *
 * A ordem vem de `demandaVsReceita`: mais procurado primeiro, "Não identificado" no fim
 * (é ausência de dado, não uma família de produto).
 */
import { PackageSearch } from 'lucide-react'
import type { LinhaDemanda } from '@/lib/analises'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { formatCurrency, cn } from '@/lib/utils'
import { SecaoAnalise, intensidadeDaPosicao } from './base'

export default function DemandaProdutos({
  linhas, totalConversas, totalReceita,
}: {
  linhas: LinhaDemanda[]
  totalConversas: number
  totalReceita: number
}) {
  const uteis = linhas.filter((l) => l.conversas > 0 || l.receita > 0)
  const maior = Math.max(1, ...uteis.map((l) => l.conversas))

  return (
    <SecaoAnalise
      icone={PackageSearch}
      titulo="O que pedem × o que fecha"
      direita={
        <span className="text-[11px] tabular-nums text-muted-foreground">
          <InfoTooltip
            label={`${totalConversas} conversas · ${formatCurrency(totalReceita)}`}
            tip={'A barra é a parte das conversas lidas pela IA que pediu cada produto; à direita, a receita fechada do produto no período. "Não identificado" é conversa em que a IA não reconheceu o produto — ausência de dado, por isso fica no fim.'} />
        </span>
      }
    >
      {uteis.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          Sem produto identificado no período.
        </p>
      ) : (
        <ul className="divide-y divide-border/50">
          {uteis.map((l, i) => (
            <li key={l.id}
              className="grid grid-cols-[minmax(0,13rem)_1fr_auto] items-center gap-4 px-2 py-2.5">
              <span className={cn('truncate text-sm font-medium',
                !l.identificado && 'text-muted-foreground')}>
                {l.rotulo}
              </span>
              <span className="h-2 w-full overflow-hidden rounded-full bg-muted/60"
                title={`${l.pctDemanda.toFixed(0)}% das conversas`}>
                <span
                  className={cn('block h-full rounded-full transition-all duration-500',
                    l.identificado ? 'bg-primary' : 'bg-muted-foreground/40')}
                  style={{
                    width: `${l.conversas > 0 ? Math.max((l.conversas / maior) * 100, 3) : 0}%`,
                    opacity: l.identificado ? intensidadeDaPosicao(i) : undefined,
                  }}
                />
              </span>
              <span className="whitespace-nowrap text-right text-sm tabular-nums">
                <span className="font-semibold">{l.conversas}</span>
                <span className="text-xs text-muted-foreground"> conversa{l.conversas === 1 ? '' : 's'} · </span>
                {l.receita > 0
                  ? <span className="font-semibold">{formatCurrency(l.receita)}</span>
                  : <span className="text-muted-foreground/50">—</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SecaoAnalise>
  )
}
