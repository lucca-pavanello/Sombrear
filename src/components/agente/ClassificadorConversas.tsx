/**
 * Leitura das conversas pela IA — veredito por conversa (venda / negociação /
 * perdida / sem interesse) com o motivo em uma frase, gravado no CRM pela
 * edge function `classificar-conversas`.
 *
 * Aqui ficam as duas peças visuais: o resumo (aba "Situação" do card "O que a IA
 * leu nas conversas", em InsightsAmanda) e o selo que aparece na linha de cada lead.
 */
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2, LifeBuoy, Loader2, MessagesSquare, MinusCircle, Sparkles, XCircle,
} from 'lucide-react'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { classificarPendentes } from '@/lib/analises/classificar'
import { cn } from '@/lib/utils'
import type { CrmLead } from '@/hooks/useAgenteIA'

type Resultado = 'venda' | 'negociacao' | 'perdida' | 'pos_venda' | 'sem_interesse' | 'indefinido'

const ESTILO: Record<Resultado, { label: string; classe: string; Icone: typeof CheckCircle2 }> = {
  venda:         { label: 'Virou venda',   classe: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', Icone: CheckCircle2 },
  negociacao:    { label: 'Negociando',    classe: 'bg-primary/12 text-primary border-primary/30',                                    Icone: MessagesSquare },
  perdida:       { label: 'Perdida',       classe: 'bg-destructive/10 text-destructive border-destructive/30',                        Icone: XCircle },
  pos_venda:     { label: 'Pós-venda',     classe: 'bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/30',                   Icone: LifeBuoy },
  sem_interesse: { label: 'Sem interesse', classe: 'bg-muted text-muted-foreground border-border',                                     Icone: MinusCircle },
  indefinido:    { label: 'Indefinido',    classe: 'bg-muted text-muted-foreground border-border',                                     Icone: MinusCircle },
}

const ORDEM: Resultado[] = ['venda', 'negociacao', 'perdida', 'pos_venda', 'sem_interesse', 'indefinido']

/** No resumo, só venda (verde) e perdida (vermelho) têm cor; o resto é cinza (cliente, 12/2026). */
const NEUTRO = 'bg-muted text-muted-foreground border-border'
const corDoResumo = (r: Resultado) => (r === 'venda' || r === 'perdida' ? ESTILO[r].classe : NEUTRO)

/** Selo compacto pra linha do lead. */
export function SeloClassificacao({ lead, className, neutro }: {
  lead: CrmLead; className?: string
  /** texto neutro e só o ícone na cor do veredito (linha da lista de leads) */
  neutro?: boolean
}) {
  const r = (lead.classificacao_ia ?? '') as Resultado
  if (!ESTILO[r]) return null
  const { label, classe, Icone } = ESTILO[r]
  const corIcone = classe.split(' ').filter(c => c.includes('text-')).join(' ')
  return (
    <span
      title={lead.classificacao_motivo ? `IA: ${lead.classificacao_motivo}` : 'Classificado pela IA'}
      className={cn('inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
        neutro ? 'border-border text-muted-foreground' : classe, className)}
    >
      <Icone className={cn('h-2.5 w-2.5 shrink-0', neutro && corIcone)} />
      {label}
    </span>
  )
}

interface Props {
  leads: CrmLead[]
  toast: (type: 'success' | 'error' | 'info', message: string) => void
}

export default function ClassificadorConversas({ leads, toast }: Props) {
  const qc = useQueryClient()
  const [rodando, setRodando] = useState(false)
  const [feitas, setFeitas] = useState(0)

  const { contagem, classificadas, pendentes, motivosPerdidas, nHistoricas } = useMemo(() => {
    const comConversa = leads.filter(l => (l.resumo_conversa ?? '').trim().length >= 20)
    const nHistoricas = comConversa.filter(l => (l.status_lead ?? '').toLowerCase().trim() === 'historico').length
    const classificadas = comConversa.filter(l => !!l.classificacao_ia)
    const contagem = ORDEM.map(r => ({ r, n: classificadas.filter(l => l.classificacao_ia === r).length }))
      .filter(x => x.n > 0)
    const motivosPerdidas = classificadas
      .filter(l => l.classificacao_ia === 'perdida' && l.classificacao_motivo)
      .slice(0, 3)
      .map(l => ({ nome: l.nome ?? 'Lead', motivo: l.classificacao_motivo as string }))
    return { contagem, classificadas, pendentes: comConversa.length - classificadas.length, motivosPerdidas, nHistoricas }
  }, [leads])

  /**
   * Analisa em rodadas até acabar a fila. As rodadas e a invalidação do cache moram em
   * `src/lib/analises/classificar.ts` desde que a aba Análise passou a disparar a mesma
   * leitura — inclusive a correção da chave de cache, que aqui apontava pra uma query
   * inexistente (`['crm-leads']`) e fazia a tela depender do realtime pra atualizar.
   */
  async function analisar() {
    if (rodando) return
    setRodando(true)
    setFeitas(0)
    try {
      const r = await classificarPendentes(qc, setFeitas)
      if (r.total === 0) toast('info', r.mensagem ?? 'Nada novo pra analisar.')
      else {
        toast('success', `${r.total} conversa${r.total > 1 ? 's' : ''} analisada${r.total > 1 ? 's' : ''} pela IA.`)
        if (r.restantes) toast('info', `Ainda faltam ${r.restantes} — clique de novo pra continuar.`)
      }
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Não consegui analisar agora.')
    } finally {
      setRodando(false)
    }
  }

  const total = classificadas.length + pendentes

  // sem moldura: mora dentro do card "O que a IA leu nas conversas" (InsightsAmanda)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs tabular-nums text-muted-foreground">
          {total === 0 ? 'Nenhuma conversa com texto suficiente no período' : (
            <InfoTooltip
              label={`${classificadas.length} de ${total} conversas lidas`}
              tip={[
                'A IA lê cada conversa e diz se virou venda, está em negociação ou foi perdida, e o motivo.',
                nHistoricas > 0 ? `Inclui ${nHistoricas} do histórico da loja.` : null,
              ].filter(Boolean).join(' ')}
            />
          )}
        </p>
        <button
          type="button"
          onClick={analisar}
          disabled={rodando}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-60"
        >
          {rodando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {rodando
            ? (feitas > 0 ? `Analisando… ${feitas} prontas` : 'Analisando…')
            : pendentes > 0 ? `Analisar ${pendentes} conversa${pendentes > 1 ? 's' : ''}` : 'Reanalisar'}
        </button>
      </div>

      {total > 0 && classificadas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          A IA lê cada conversa e diz se virou venda, está em negociação ou foi perdida — e o motivo.
          Clique em <strong>Analisar</strong> pra rodar sobre as conversas já registradas.
        </p>
      ) : classificadas.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {contagem.map(({ r, n }) => {
              const { label, Icone } = ESTILO[r]
              return (
                <span key={r} className={cn('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold', corDoResumo(r))}>
                  <Icone className="h-3.5 w-3.5 shrink-0" />
                  {n} {label.toLowerCase()}
                </span>
              )
            })}
          </div>

          {motivosPerdidas.length > 0 && (
            <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground/45">
                Por que perdemos (nas palavras da IA)
              </p>
              <ul className="space-y-1">
                {motivosPerdidas.map((m, i) => (
                  <li key={i} className="text-xs text-foreground/70">
                    <span className="font-semibold text-foreground">{m.nome}:</span> {m.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}
