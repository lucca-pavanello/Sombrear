/**
 * Rentabilidade por modelo — uma barra por modelo, do tamanho da receita, dividida em
 * custo (cinza) e lucro (laranja). Receita e margem ao lado; o resto vai no title.
 *
 * Receita, custo e margem saem SÓ das vendas fechadas do período. Cotação é uso da
 * calculadora pelo balcão — misturar o custo das cotações com a receita das vendas já
 * produziu margem de -1851% nesta tela. Ticket e margem do período moram no topo.
 */
import { useState } from 'react'
import { Wallet } from 'lucide-react'
import { segmentado } from '@/components/shared/estilos'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import type { LinhaModelo } from '@/lib/analises'
import { formatCurrency, cn } from '@/lib/utils'
import { SecaoAnalise, useVisivel, intensidadeDaPosicao } from './base'

function Legenda({ cor, rotulo }: { cor: string; rotulo: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className={cn('h-2.5 w-2.5 rounded-sm', cor)} aria-hidden="true" />
      {rotulo}
    </span>
  )
}

export default function BlocoDinheiro({ porModelo, porTecido }: { porModelo: LinhaModelo[]; porTecido: LinhaModelo[] }) {
  const { ref, visivel } = useVisivel<HTMLUListElement>()
  const modelosComVenda = porModelo.filter((l) => l.vendas > 0).length
  // com um modelo só (quase sempre rolô) o corte por modelo é uma barra: abre no tecido
  const [escolha, setEscolha] = useState<'modelo' | 'tecido' | null>(null)
  const visao = escolha ?? (modelosComVenda <= 1 ? 'tecido' : 'modelo')
  // por modelo entram também os que só foram orçados (12/2026: o antigo "Orçamentos por
  // modelo" do painel de vendas mora aqui agora); por tecido, só o que vendeu
  const comVenda = (visao === 'modelo' ? porModelo.filter((l) => l.vendas > 0 || l.cotacoes > 0) : porTecido.filter((l) => l.vendas > 0))
    .sort((a, b) => b.receita - a.receita || b.cotacoes - a.cotacoes)
  const maior = Math.max(1, ...comVenda.map((l) => l.receita))
  const totais = comVenda.reduce(
    (s, l) => ({ receita: s.receita + l.receita, custo: s.custo + l.custo }),
    { receita: 0, custo: 0 },
  )
  const margemTotal = totais.receita > 0 && totais.custo > 0
    ? ((totais.receita - totais.custo) / totais.receita) * 100 : null

  return (
    <SecaoAnalise
      icone={Wallet}
      titulo="Rentabilidade"
      direita={
        <span className="flex items-center gap-3">
          <Legenda cor="bg-muted-foreground/30" rotulo="Custo" />
          <Legenda cor="bg-primary" rotulo="Lucro" />
          <span className="text-[11px] text-muted-foreground">
            <InfoTooltip label="" tip="Só vendas fechadas do período. Tecido é agrupado sem a cor (Screen 1%, Screen 3%, Blackout…). Passe o mouse numa linha para ver vendas, cotações e custo." />
          </span>
          <div className={segmentado.trilho} role="tablist" aria-label="Agrupar por">
            {([['modelo', 'Modelo'], ['tecido', 'Tecido']] as const).map(([id, rotulo]) => (
              <button key={id} type="button" role="tab" aria-selected={visao === id}
                onClick={() => setEscolha(id)}
                className={cn(segmentado.item, visao === id ? segmentado.ativo : segmentado.inativo)}>
                {rotulo}
              </button>
            ))}
          </div>
        </span>
      }
    >
      {comVenda.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">Nenhuma venda fechada neste período.</p>
      ) : (
        <>
          <ul ref={ref} className="space-y-3.5">
            {comVenda.map((l, i) => {
              const largura = (l.receita / maior) * 100
              const temCusto = l.custo > 0
              const parteCusto = temCusto ? Math.min(1, l.custo / l.receita) : 0
              return (
                <li key={l.modelo}
                  className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-4"
                  title={`${l.vendas} venda${l.vendas === 1 ? '' : 's'} · ${l.cotacoes} cotaç${l.cotacoes === 1 ? 'ão' : 'ões'}${temCusto ? ` · custo ${formatCurrency(l.custo)}` : ' · sem custo registrado'}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground/85">{l.modelo}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {l.vendas} vendido{l.vendas === 1 ? '' : 's'}
                      {visao === 'modelo' && <> · {l.vendas + l.cotacoes} orçado{l.vendas + l.cotacoes === 1 ? '' : 's'}</>}
                    </span>
                  </span>
                  <div className="h-3.5 overflow-hidden rounded-full bg-muted/60">
                    <div className="flex h-full origin-left transition-transform duration-700 ease-out motion-reduce:transition-none"
                      style={{ width: `${largura}%`, transform: `scaleX(${visivel ? 1 : 0})` }}>
                      {temCusto ? (
                        <>
                          <div className="h-full bg-muted-foreground/30" style={{ width: `${parteCusto * 100}%` }} />
                          <div className="h-full bg-primary" style={{ width: `${(1 - parteCusto) * 100}%`, opacity: intensidadeDaPosicao(i) }} />
                        </>
                      ) : <div className="h-full w-full bg-primary/40" />}
                    </div>
                  </div>
                  <span className="w-36 text-right text-sm tabular-nums">
                    {l.receita > 0
                      ? <span className="font-bold text-foreground">{formatCurrency(l.receita)}</span>
                      : <span className="text-muted-foreground/40">—</span>}
                    {l.receita > 0 && <span className="ml-2 text-muted-foreground">{l.margem !== null ? `${l.margem.toFixed(0)}%` : '—'}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
          {comVenda.length > 1 && (
            <p className="mt-4 border-t border-border/60 pt-3 text-right text-sm tabular-nums">
              <span className="text-muted-foreground">Total </span>
              <span className="font-bold text-foreground">{formatCurrency(totais.receita)}</span>
              <span className="ml-2 text-muted-foreground">{margemTotal !== null ? `${margemTotal.toFixed(0)}%` : '—'}</span>
            </p>
          )}
        </>
      )}
    </SecaoAnalise>
  )
}
