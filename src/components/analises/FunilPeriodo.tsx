/**
 * O caminho até a venda, desenhado como funil: cada etapa é uma faixa centralizada com a
 * largura proporcional à maior, do laranja cheio ao claro, e entre uma e outra a
 * passagem ("23% seguiram").
 *
 * As etapas vêm de bases diferentes e a tela diz isso (no ⓘ): conversa e orçamento saem
 * do CRM da Amanda, venda sai do Semanário. Por isso a última faixa pode ser MAIOR que a
 * do meio — é venda de balcão, que entrou sem passar pelo WhatsApp.
 */
import { ArrowDown, GitBranch } from 'lucide-react'
import type { Funil } from '@/lib/analises'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { cn } from '@/lib/utils'
import { SecaoAnalise, NumeroAnimado, useVisivel } from './base'

/** forte → fraco: a primeira faixa é o laranja cheio */
const OPACIDADE = [1, 0.72, 0.5, 0.36]

export default function FunilPeriodo({ funil }: { funil: Funil }) {
  const vazio = funil.etapas.every((e) => e.valor === 0)
  const { ref, visivel } = useVisivel<HTMLOListElement>()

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
        <ol ref={ref} className="mx-auto flex max-w-3xl flex-col items-center">
          {funil.etapas.map((e, i) => {
            const largura = Math.max(e.fatia, 0.42) * 100
            const forte = i === 0
            return (
              <li key={e.id} className="flex w-full flex-col items-center">
                {e.passagem !== null && (
                  <span className="my-1.5 inline-flex items-center gap-1 rounded-full bg-muted/70 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground/70">
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    {e.passagem.toFixed(0)}% seguiram
                  </span>
                )}
                <div className="relative flex h-14 w-full justify-center">
                  <div
                    className="absolute inset-y-0 rounded-xl bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
                    style={{ width: `${visivel ? largura : 8}%`, opacity: OPACIDADE[i] ?? 0.3 }}
                    aria-hidden="true"
                  />
                  <div className={cn('relative z-10 flex items-center gap-2.5 px-4',
                    forte ? 'text-primary-foreground' : 'text-foreground')}>
                    <span className="font-display text-2xl font-bold tabular-nums">
                      <NumeroAnimado valor={e.valor} />
                    </span>
                    <span className={cn('text-sm font-semibold', forte ? 'text-primary-foreground/90' : 'text-foreground/75')}>
                      <InfoTooltip label={e.rotulo} tip={e.nota} />
                    </span>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </SecaoAnalise>
  )
}
