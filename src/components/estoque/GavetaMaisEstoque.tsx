import { useEffect } from 'react'
import { BarChart2, ChevronDown, LayoutDashboard, MapPin, MoreHorizontal, Settings, ShoppingBag, ShoppingCart, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FRASE_GAVETA_MAIS, abasDaGaveta, botaoDaBarra, nomeNaGaveta } from '@/lib/estoque/abas'

const ICONE: Record<string, LucideIcon> = {
  'visao-geral': LayoutDashboard, 'vendas': ShoppingCart, 'localizacoes': MapPin,
  'analises': BarChart2, 'acoes': ShoppingBag, 'configuracao': Settings,
}

const ID_GAVETA = 'estoque-gaveta-mais'

/** Botão "Mais" no fim da barra de Estoque. Aceso quando a tela aberta mora na gaveta. */
export function BotaoMaisEstoque({ sub, aberto, onClick, onMouseDown }: {
  sub: string
  aberto: boolean
  onClick: () => void
  onMouseDown?: (e: React.MouseEvent<HTMLButtonElement>) => void
}) {
  const nome = nomeNaGaveta(sub)
  const aceso = botaoDaBarra(sub) === 'mais'
  return (
    <button
      type="button"
      data-tab="mais"
      onClick={onClick}
      onMouseDown={onMouseDown}
      aria-expanded={aberto}
      aria-controls={ID_GAVETA}
      title={nome ? `Mais: ${nome}` : 'Mais telas'}
      className={cn(
        'relative flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        aceso ? 'bg-card text-primary shadow-elevated'
          : aberto ? 'bg-card/60 text-foreground'
          : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
      )}
    >
      <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">{nome ? `Mais: ${nome}` : 'Mais'}</span>
      <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', aberto && 'rotate-180')} aria-hidden="true" />
    </button>
  )
}

/**
 * Gaveta "Mais": as telas de Estoque que dependem de lançar entrada e saída de material.
 * Nada foi apagado; só saíram da frente. Abre logo abaixo da barra.
 */
export default function GavetaMaisEstoque({ sub, onEscolher, onFechar }: {
  sub: string
  onEscolher: (id: string) => void
  onFechar: () => void
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onFechar])

  const aberta = nomeNaGaveta(sub)
  return (
    <div id={ID_GAVETA} className="-mt-3 mb-6 rounded-xl border bg-card px-4 py-3 shadow-sm">
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{FRASE_GAVETA_MAIS}</p>
        <button type="button" onClick={onFechar} aria-label="Fechar"
          className="-mr-1 shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {abasDaGaveta().map(({ id, label }) => {
          const Icon = ICONE[id] ?? MoreHorizontal
          const atual = aberta === label
          return (
            <button key={id} type="button" onClick={() => onEscolher(id)} aria-current={atual ? 'page' : undefined}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                atual ? 'border-primary text-primary' : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
              )}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
