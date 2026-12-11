import { useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronUp, Send, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/primitives'
import { OVERLAY } from '@/components/conversas/pecas'
import type { TotaisResumo } from '@/lib/orcamentoCompleto'

const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * Abaixo de xl a coluna do resumo não cabe: o total e o Gerar ficam numa barra
 * fixa embaixo, e tocar no total abre o resumo inteiro numa gaveta.
 */
export default function BarraResumoMobile({ total, falta, enviando, enviado, formId, children }: {
  total: TotaisResumo
  falta: string | null
  enviando: boolean
  enviado: boolean
  formId: string
  /** o <ResumoOrcamento /> que a gaveta mostra */
  children: ReactNode
}) {
  const [aberta, setAberta] = useState(false)
  const temValor = total.total > 0

  return (
    <Dialog.Root open={aberta} onOpenChange={setAberta}>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] xl:hidden">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <Dialog.Trigger asChild>
            <button type="button"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              aria-label="Abrir o resumo do orçamento">
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-foreground/65">
                  {total.parcial && temValor ? 'Total a partir de' : 'Total'}
                </span>
                <span className={cn(
                  'block truncate font-display text-xl font-bold tabular-nums text-foreground transition-opacity duration-200',
                  total.calculando && 'opacity-60',
                )}>
                  {temValor ? brl(total.total) : <span className="text-foreground/30">R$ —</span>}
                </span>
              </span>
              <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </Dialog.Trigger>
          <Button type="submit" form={formId} variant="brand" size="lg" className="shrink-0"
            loading={enviando} disabled={enviado || falta != null}>
            {!enviando && <Send className="h-4 w-4" aria-hidden="true" />}
            {enviado ? 'Gerado' : 'Gerar'}
          </Button>
        </div>
      </div>

      <Dialog.Portal>
        <Dialog.Overlay className={cn(OVERLAY, 'xl:hidden')} />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[70] max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl outline-none duration-200 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom xl:hidden"
        >
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="font-display text-sm font-semibold tracking-wide">Resumo do orçamento</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label="Fechar o resumo"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
