/**
 * Confirmação antes de tirar o acesso de alguém — mesmo padrão do
 * ConfirmarExclusaoVenda. Mostra nome e e-mail porque é por aí que se percebe
 * o clique na linha errada; o foco começa em Cancelar.
 */
import { useRef } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, UserX } from 'lucide-react'
import type { Profile } from '@/hooks/useProfile'
import { Button } from '@/components/ui/primitives'

export default function ConfirmarRevogacao({ pessoa, salvando, onConfirmar, onCancelar }: {
  pessoa: Profile
  salvando: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  const cancelarRef = useRef<HTMLButtonElement>(null)
  const pendente = pessoa.approved === null
  return (
    <Dialog.Root open onOpenChange={aberto => { if (!aberto && !salvando) onCancelar() }}>
      <Dialog.Portal>
        {/* o overlay centraliza (grid): com translate no Content, a animação de entrada faria ele vir de lado */}
        <Dialog.Overlay className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/50 p-4 animate-in fade-in-0">
          <Dialog.Content
            role="alertdialog"
            onOpenAutoFocus={e => { e.preventDefault(); cancelarRef.current?.focus() }}
            className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-2xl outline-none animate-in fade-in-0 zoom-in-95"
          >
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
            </div>
            <Dialog.Title className="font-display text-base font-semibold">
              {pendente ? 'Recusar este cadastro?' : 'Revogar o acesso?'}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">
              {pendente
                ? 'A pessoa continua sem entrar no sistema. Se mudar de ideia, aprove depois em Acesso revogado.'
                : 'A pessoa deixa de entrar no sistema. Se mudar de ideia, libere de novo em Acesso revogado.'}
            </Dialog.Description>

            <div className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3">
              <p className="break-words text-sm font-semibold text-foreground">{pessoa.full_name || 'Sem nome'}</p>
              <p className="mt-0.5 break-all text-xs text-muted-foreground">{pessoa.email}</p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button ref={cancelarRef} variant="outline" onClick={onCancelar} disabled={salvando}>Cancelar</Button>
              <Button variant="destructive" onClick={onConfirmar} loading={salvando} className="whitespace-nowrap px-3">
                {!salvando && <UserX className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />}
                {pendente ? 'Recusar' : 'Revogar acesso'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
