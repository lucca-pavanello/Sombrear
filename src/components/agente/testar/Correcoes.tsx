/**
 * "Correções em uso": o que a equipe marcou como Corrigir e a Amanda de teste já segue. Cada uma é uma proposta
 * pendente: vale no teste na hora, e só chega na Amanda do WhatsApp quando alguém leva pro prompt de verdade.
 * `aberta`: a versão da lateral (computador), sempre à vista; sem ela, o recolhível do celular.
 */
import { CheckCircle2, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { cartao } from '@/components/shared/estilos'
import { cn } from '@/lib/utils'
import { useCorrecoes, useResolverCorrecao, type Correcao } from '@/hooks/useTestarIA'

type Resolver = ReturnType<typeof useResolverCorrecao>

function Lista({ correcoes, resolver, admin }: { correcoes: Correcao[]; resolver: Resolver; admin: boolean }) {
  const ocupada = (id: number, acao: string) => resolver.isPending && resolver.variables?.id === id && resolver.variables.acao === acao
  return (
    <>
      <ul className="grid gap-2">
        {correcoes.map(c => (
          <li key={c.id} className="grid gap-1.5 rounded-lg border border-border bg-background px-3 py-2.5">
            <p className="break-words text-sm">{c.comentario}</p>
            <p className="truncate text-xs text-muted-foreground" title={c.resposta}>Sobre: “{c.resposta.replace(/\n/g, ' ')}”</p>
            {c.autor && <p className="truncate text-[11px] text-muted-foreground">Por {c.autor}</p>}
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {admin && (
                <Button size="sm" variant="ghost" className="max-sm:min-h-10" loading={ocupada(c.id, 'incorporar')}
                  title="A correção já foi levada pro prompt da Amanda do WhatsApp: sai da lista do teste"
                  onClick={() => resolver.mutate({ id: c.id, acao: 'incorporar' })}>Já apliquei</Button>
              )}
              <Button size="sm" variant="ghost" className="max-sm:min-h-10" loading={ocupada(c.id, 'tirar_correcao')}
                onClick={() => resolver.mutate({ id: c.id, acao: 'tirar_correcao' })}>Tirar</Button>
            </div>
          </li>
        ))}
      </ul>
      {resolver.isError && <p role="alert" className="pt-2 text-xs text-destructive">{resolver.error.message}</p>}
    </>
  )
}

export default function CorrecoesEmUso({ aberta }: { aberta?: boolean }) {
  const { data, isLoading, isError } = useCorrecoes()
  const resolver = useResolverCorrecao()
  const correcoes = data?.correcoes ?? []
  const admin = data?.admin === true
  const n = correcoes.length
  if (aberta) {
    return (
      <section aria-label="Correções em uso" className={cn(cartao, 'grid gap-3 p-4')}>
        <h2 className="text-sm font-semibold">Correções em uso{n ? ` (${n})` : ''}</h2>
        {isLoading ? <div className="grid gap-2"><div className="h-16 rounded-lg skeleton-shimmer" /><div className="h-16 rounded-lg skeleton-shimmer" /></div>
          : isError ? <p className="text-xs text-destructive">Não consegui carregar as correções agora.</p>
            : n ? <Lista correcoes={correcoes} resolver={resolver} admin={admin} />
              : <p className="text-xs text-muted-foreground">Nenhuma correção ainda. Quando você corrigir uma resposta, ela aparece aqui e já vale nas próximas do teste.</p>}
        <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
          Valem só aqui no teste. A Amanda do WhatsApp só muda depois que a correção é revisada e levada pro prompt dela.
        </p>
      </section>
    )
  }
  if (!n) return null
  return (
    <details className="group shrink-0 border-b border-border/60">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-xs transition-colors hover:bg-muted/30">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <span className="flex-1">O teste já segue {n === 1 ? '1 correção' : `${n} correções`} da equipe</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="max-h-56 overflow-y-auto px-4 pb-3"><Lista correcoes={correcoes} resolver={resolver} admin={admin} /></div>
    </details>
  )
}
