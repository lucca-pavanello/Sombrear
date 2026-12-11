/**
 * Vendedores — quem vendeu no período.
 *
 * Juntou três peças do antigo "Painel de vendas" (ranking com medalha, gráfico de
 * orçamentos por responsável e a lista "vendas por responsável" da operação), que viviam
 * num bloco recolhido com filtro próprio. Agora segue o período da página: uma linha por
 * pessoa, barra do faturamento (forte → fraco), vendas e orçamentos feitos ao lado.
 */
import { Users } from 'lucide-react'
import { formatCurrency, cn } from '@/lib/utils'
import { SecaoAnalise, intensidadeDaPosicao, useVisivel } from './base'

export type LinhaVendedor = { nome: string; faturamento: number; vendas: number; orcamentos: number }

const iniciais = (nome: string) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')

export default function Vendedores({ linhas }: { linhas: LinhaVendedor[] }) {
  const { ref, visivel } = useVisivel<HTMLUListElement>()
  const maior = Math.max(1, ...linhas.map((l) => l.faturamento))

  return (
    <SecaoAnalise
      icone={Users}
      titulo="Vendedores"
      direita={<span className="text-[11px] text-muted-foreground">faturamento · vendas · orçamentos feitos</span>}
    >
      {linhas.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">Nenhuma venda nem orçamento neste período.</p>
      ) : (
        <ul ref={ref} className="divide-y divide-border/50">
          {linhas.map((l, i) => (
            <li key={l.nome} className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-4 px-1 py-2.5">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  i === 0 && l.faturamento > 0 ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                  {iniciais(l.nome)}
                </span>
                <span className="truncate text-sm font-semibold text-foreground/85">{l.nome}</span>
              </span>
              <span className="h-2.5 w-full overflow-hidden rounded-full bg-muted/60">
                <span className="block h-full origin-left rounded-full bg-primary transition-transform duration-700 ease-out motion-reduce:transition-none"
                  style={{
                    width: `${l.faturamento > 0 ? Math.max((l.faturamento / maior) * 100, 3) : 0}%`,
                    opacity: intensidadeDaPosicao(i),
                    transform: `scaleX(${visivel ? 1 : 0})`,
                  }} />
              </span>
              <span className="flex items-baseline gap-4 whitespace-nowrap text-sm tabular-nums">
                <span className={cn('w-28 text-right font-bold', l.faturamento > 0 ? 'text-foreground' : 'text-muted-foreground/40')}>
                  {l.faturamento > 0 ? formatCurrency(l.faturamento) : '—'}
                </span>
                <span className="w-16 text-right text-xs text-muted-foreground">
                  <b className="font-semibold text-foreground/80">{l.vendas}</b> venda{l.vendas === 1 ? '' : 's'}
                </span>
                <span className="w-20 text-right text-xs text-muted-foreground">
                  <b className="font-semibold text-foreground/80">{l.orcamentos}</b> orçamento{l.orcamentos === 1 ? '' : 's'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SecaoAnalise>
  )
}
