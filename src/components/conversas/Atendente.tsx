import { useMemo, useRef, useState } from 'react'
import { Bot, Check, ChevronDown, UserRound, UserX } from 'lucide-react'
import { useAgentes, useAlternarIA, useAtribuir } from '@/hooks/useConversas'
import { useProfile } from '@/hooks/useProfile'
import { atendenteDe, ehIA, escolhiveis, meuAgente, rotuloDoAgente, type Agente } from '@/lib/conversas/atendentes'
import { cn } from '@/lib/utils'
import Flutuante from './Flutuante'

/**
 * Quem atende a conversa: o "assignee" do Chatwoot, trocado pela function `conversas` (ação
 * `atribuir`). Passar para alguém da equipe pausa a Amanda (etiqueta `humano`, ação `ia`); devolver
 * para a Amanda religa. "Ninguém" só tira o responsável e não mexe na IA.
 */

/** a bolinha com a inicial; a Amanda ganha o robô */
export function AvatarAgente({ agente, className }: { agente: Pick<Agente, 'nome'>; className?: string }) {
  const ia = ehIA(agente)
  return (
    <span aria-hidden="true" className={cn('inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[9px] font-bold text-muted-foreground', className)}>
      {ia ? <Bot className="h-2.5 w-2.5 text-primary" /> : rotuloDoAgente(agente).charAt(0).toUpperCase()}
    </span>
  )
}

/** o agente do Chatwoot de quem está logado (para o filtro "Minhas") */
export function useMeuAgente(agentes: readonly Agente[] | undefined): Agente | null {
  const { data: perfil } = useProfile()
  return useMemo(
    () => (agentes && perfil ? meuAgente(agentes, { email: perfil.email, nome: perfil.full_name }) : null),
    [agentes, perfil])
}

/**
 * O seletor "Atendente": Ninguém, a Amanda e a equipe da caixa. `variante` cabecalho = botão
 * compacto do chat; detalhe = linha larga no painel de detalhes (é onde fica no celular).
 */
export function SeletorAtendente({ conversaId, variante = 'cabecalho', className }: {
  conversaId: number
  variante?: 'cabecalho' | 'detalhe'
  className?: string
}) {
  const botao = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const at = useAgentes()
  const atribuir = useAtribuir()
  const alternarIA = useAlternarIA()
  const agentes = at.data?.agentes ?? []
  const idAtual = atendenteDe(conversaId, at.data)
  const atual = agentes.find(a => a.id === idAtual) ?? null
  const opcoes = escolhiveis(agentes)
  const semLeitura = !at.data?.atribuidas

  const escolher = (agenteId: number | null) => {
    setErro(null)
    setAberto(false)
    if (agenteId === idAtual) return
    const escolhido = agentes.find(a => a.id === agenteId) ?? null
    atribuir.mutate({ conversaId, agenteId }, {
      onError: e => setErro(e.message),
      // equipe assumiu → a Amanda para; voltou para a Amanda → ela responde de novo
      onSuccess: () => {
        if (!escolhido) return
        alternarIA.mutate({ conversaId, ligada: ehIA(escolhido) }, {
          onError: e => setErro(`Atendente trocado, mas a IA não mudou: ${e.message}`),
        })
      },
    })
  }
  const rotulo = at.isLoading ? 'Carregando…' : semLeitura ? 'Atendente' : atual ? rotuloDoAgente(atual) : 'Ninguém'

  return (
    <div className={cn(variante === 'detalhe' && 'space-y-1.5', className)}>
      <button
        ref={botao} type="button" onClick={() => setAberto(a => !a)} disabled={at.isError && !at.data}
        aria-haspopup="dialog" aria-expanded={aberto}
        title={atual ? `Atendente: ${rotuloDoAgente(atual)}. Clique para trocar.` : 'Escolher quem atende esta conversa'}
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-full border text-xs font-semibold transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50',
          variante === 'cabecalho' ? 'h-8 max-w-[11rem] px-2.5' : 'h-10 w-full rounded-xl px-3 text-sm',
          atual ? 'border-border text-foreground hover:bg-muted' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        {atual ? <AvatarAgente agente={atual} /> : <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate text-left">{variante === 'detalhe' && !atual && !semLeitura ? 'Ninguém atendendo' : rotulo}</span>
        {atribuir.isPending || alternarIA.isPending
          ? <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" aria-label="Salvando" />
          : <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />}
      </button>
      {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}

      <Flutuante ancora={botao} aberto={aberto} fechar={() => setAberto(false)} rotulo="Quem atende" largura={232} alinhar={variante === 'detalhe' ? 'inicio' : 'fim'}>
        <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Quem atende</p>
        {at.isError && !at.data ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">Não deu para ler os atendentes agora.</p>
        ) : (
          <ul>
            {[null, ...opcoes].map(a => {
              const id = a?.id ?? null
              const marcado = !semLeitura && id === idAtual
              return (
                <li key={id ?? 'ninguem'}>
                  <button
                    type="button" role="menuitemradio" aria-checked={marcado} onClick={() => escolher(id)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    {a ? <AvatarAgente agente={a} className="h-5 w-5 text-[10px]" /> : <UserX className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span className="min-w-0 flex-1 truncate">{a ? rotuloDoAgente(a) : 'Ninguém'}</span>
                    <Check className={cn('h-3.5 w-3.5 shrink-0 text-primary', !marcado && 'invisible')} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-1 border-t border-border px-2 pb-1 pt-2 text-[11px] leading-snug text-muted-foreground">
          Passar para a equipe pausa a Amanda; voltar para a Amanda religa.
        </p>
      </Flutuante>
    </div>
  )
}
