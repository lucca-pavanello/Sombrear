import { useState, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * O lugar fixo da descrição de uma aba: ícone e título, uma frase "o que é", uma linha de
 * destaque opcional (ex.: "O cliente paga", "Medida") e o resto das explicações recolhido
 * em "Como funciona". Nenhuma tela escreve parágrafo solto fora daqui.
 *
 * Nasceu na Tabela de Preços; Estoque usa o mesmo.
 */
export function CabecalhoAba({ icone: Icon, titulo, oQueE, destaque, comoFunciona, acoes }: {
  icone: LucideIcon
  titulo: string
  oQueE: string
  destaque?: { rotulo: string; texto: ReactNode }
  comoFunciona?: string[]
  /** botões à direita, depois de "Como funciona" */
  acoes?: ReactNode
}) {
  const [aberto, setAberto] = useState(false)
  const link = 'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
  return (
    <header className="rounded-xl border-2 bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{titulo}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{oQueE.charAt(0).toUpperCase() + oQueE.slice(1)}</p>
        </div>
        <div className="-mr-2 flex shrink-0 items-center gap-1">
          {comoFunciona && comoFunciona.length > 0 && (
            <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto}
              className={cn(link, 'text-muted-foreground hover:text-foreground')}>
              Como funciona <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', aberto && 'rotate-180')} />
            </button>
          )}
          {acoes}
        </div>
      </div>
      {destaque && (
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{destaque.rotulo}</span>
          <span className="font-medium tabular-nums text-foreground">{destaque.texto}</span>
        </p>
      )}
      {aberto && comoFunciona && (
        <ul className="mt-2.5 list-disc space-y-1 border-t pl-4 pt-2.5 text-xs text-muted-foreground marker:text-muted-foreground/50">
          {comoFunciona.map(t => <li key={t}>{t}</li>)}
        </ul>
      )}
    </header>
  )
}

/** Faixa âmbar de aviso acionável (mesmo desenho dos avisos da Tabela de Preços). */
export function AvisoAcionavel({ icone: Icon, titulo, children }: {
  icone: LucideIcon; titulo: ReactNode; children?: ReactNode
}) {
  return (
    <div role="status" className="rounded-xl border-2 border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
      <p className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{titulo}
      </p>
      {children && <div className="mt-0.5 text-xs text-muted-foreground">{children}</div>}
    </div>
  )
}

/** Botão pílula dentro de um aviso âmbar. */
export const botaoDoAviso =
  'rounded-full border border-amber-500/40 bg-card px-2.5 py-0.5 text-xs font-semibold text-foreground hover:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
