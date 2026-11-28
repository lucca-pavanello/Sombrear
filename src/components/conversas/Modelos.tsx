import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, ArrowLeft, X } from 'lucide-react'
import AvisoErro from '@/components/shared/AvisoErro'
import { Button } from '@/components/ui/primitives'
import { useEnviarModelo, useModelos } from '@/hooks/useConversas'
import { categoriaDe, nomeLegivel, parametrosIniciais, preencherModelo, type ModeloConversa } from '@/lib/conversas/modelos'
import { cn } from '@/lib/utils'
import { BotaoIcone, OVERLAY } from './pecas'

/**
 * Modelos aprovados da Meta: única forma de falar com o cliente fora das 24 h. Lista, depois um
 * campo por {{n}} com a prévia de como vai chegar. Adaptado do Modelos do CRM da MIP.
 */
export default function Modelos({ aberto, fechar, conversaId, nomeContato }: {
  aberto: boolean
  fechar: () => void
  conversaId: number
  nomeContato: string | null
}) {
  const modelos = useModelos(conversaId, aberto)
  const [escolhido, setEscolhido] = useState<ModeloConversa | null>(null)
  const sair = () => { setEscolhido(null); fechar() }
  const lista = modelos.data?.modelos ?? []

  return (
    <Dialog.Root open={aberto} onOpenChange={a => { if (!a) sair() }}>
      <Dialog.Portal>
        <Dialog.Overlay className={OVERLAY} />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[70] flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border bg-card shadow-2xl outline-none"
        >
          <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-4 py-3">
            {escolhido && <BotaoIcone rotulo="Voltar pra lista de modelos" onClick={() => setEscolhido(null)}><ArrowLeft className="h-4 w-4" aria-hidden="true" /></BotaoIcone>}
            <Dialog.Title className="flex-1 font-display text-base font-semibold">
              {escolhido ? nomeLegivel(escolhido.nome) : 'Enviar modelo aprovado'}
            </Dialog.Title>
            <Dialog.Close asChild><BotaoIcone rotulo="Fechar"><X className="h-4 w-4" aria-hidden="true" /></BotaoIcone></Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {escolhido ? (
              <Preenchimento key={`${escolhido.nome}-${escolhido.idioma}`} modelo={escolhido} conversaId={conversaId} nomeContato={nomeContato} enviado={sair} />
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  Fora das 24 h, a Meta só deixa mandar modelo aprovado. Modelo de marketing é cobrado por conversa.
                </p>
                {modelos.isLoading ? (
                  <div className="grid gap-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-20 rounded-lg skeleton-shimmer" />)}</div>
                ) : modelos.isError ? (
                  <AvisoErro mensagem={modelos.error.message || 'Não deu para carregar os modelos.'} aoTentar={() => { void modelos.refetch() }} />
                ) : !lista.length ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Nenhum modelo aprovado. A Meta aprova antes de ele aparecer aqui.</p>
                ) : (
                  <ul className="grid gap-2">
                    {lista.map(m => {
                      const cat = categoriaDe(m.categoria)
                      return (
                        <li key={`${m.nome}-${m.idioma}`}>
                          <button
                            type="button" disabled={!m.disponivel} onClick={() => setEscolhido(m)}
                            className={cn('w-full rounded-lg border border-border p-3 text-left transition-colors', m.disponivel ? 'hover:bg-muted' : 'cursor-not-allowed opacity-60')}
                          >
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium">{nomeLegivel(m.nome)}</span>
                              <span className="rounded-full border px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{cat.rotulo}{cat.cobrado ? ', cobrado' : ''}</span>
                              {!m.disponivel && <span className="rounded-full border border-destructive/40 px-1.5 py-0.5 text-[10px] font-bold text-destructive">Indisponível</span>}
                            </span>
                            <span className="mt-1 line-clamp-2 block whitespace-pre-wrap text-xs text-muted-foreground">{m.corpo}</span>
                            {!m.disponivel && m.motivo && <span className="mt-1.5 block text-xs text-destructive">{m.motivo}</span>}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Preenchimento({ modelo, conversaId, nomeContato, enviado }: {
  modelo: ModeloConversa
  conversaId: number
  nomeContato: string | null
  enviado: () => void
}) {
  const [parametros, setParametros] = useState(() => parametrosIniciais(modelo, nomeContato))
  const enviar = useEnviarModelo()
  const cat = categoriaDe(modelo.categoria)
  const completo = parametros.every(p => p.trim())

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={e => {
        e.preventDefault()
        if (!completo || enviar.isPending) return
        enviar.mutate({ conversaId, nome: modelo.nome, idioma: modelo.idioma, parametros: parametros.map(p => p.trim()) }, { onSuccess: enviado })
      }}
    >
      {cat.cobrado && (
        <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-xs">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          Modelo de marketing: a Meta cobra por conversa aberta com ele.
        </p>
      )}
      {parametros.map((p, i) => (
        <div key={i} className="flex flex-col gap-1">
          <label htmlFor={`modelo-campo-${i}`} className="text-xs font-semibold text-muted-foreground">{`Campo {{${i + 1}}}`}</label>
          <input
            id={`modelo-campo-${i}`} value={p} autoFocus={i === 0 && !p}
            onChange={e => setParametros(xs => xs.map((x, j) => (j === i ? e.target.value : x)))}
            className="h-10 rounded-lg border border-border bg-background px-3 text-base outline-none transition-colors hover:border-muted-foreground/40 focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-sm"
          />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-muted-foreground">Como vai chegar</span>
        <div className="flex flex-col gap-1.5 rounded-2xl rounded-br-md border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-sm leading-relaxed">
          {modelo.cabecalho && <p className="whitespace-pre-wrap break-words font-semibold">{modelo.cabecalho}</p>}
          <p className="whitespace-pre-wrap break-words">{preencherModelo(modelo.corpo, parametros)}</p>
          {modelo.rodape && <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{modelo.rodape}</p>}
          {!!modelo.botoes?.length && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {modelo.botoes.map((b, i) => (
                <span key={i} className="rounded-md border border-border bg-background/70 px-2 py-1 text-xs font-medium" title={b.destino}>{b.texto}</span>
              ))}
            </div>
          )}
        </div>
      </div>
      {enviar.isError && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">{enviar.error.message}</p>}
      <div className="flex justify-end">
        <Button type="submit" loading={enviar.isPending} disabled={!completo}>Enviar modelo</Button>
      </div>
    </form>
  )
}
