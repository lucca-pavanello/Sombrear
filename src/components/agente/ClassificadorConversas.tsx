/**
 * Leitura das conversas pela IA — veredito por conversa (venda / negociação /
 * perdida / sem interesse) com o motivo em uma frase, gravado no CRM pela
 * edge function `classificar-conversas`.
 *
 * Aqui ficam as duas peças visuais: o painel de resumo (topo do Agente IA) e
 * o selo que aparece na linha de cada lead.
 */
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Brain, CheckCircle2, LifeBuoy, Loader2, MessagesSquare, MinusCircle, Sparkles, XCircle,
} from 'lucide-react'
import { classificarPendentes } from '@/lib/analises/classificar'
import { cn } from '@/lib/utils'
import type { CrmLead } from '@/hooks/useAgenteIA'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { RankingEtiquetas, type LinhaRanking } from '@/components/agente/RankingEtiquetas'

type Resultado = 'venda' | 'negociacao' | 'perdida' | 'pos_venda' | 'sem_interesse' | 'indefinido'

const ESTILO: Record<Resultado, { label: string; classe: string; Icone: typeof CheckCircle2 }> = {
  venda:         { label: 'Virou venda',   classe: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', Icone: CheckCircle2 },
  negociacao:    { label: 'Negociando',    classe: 'bg-primary/12 text-primary border-primary/30',                                    Icone: MessagesSquare },
  perdida:       { label: 'Perdida',       classe: 'bg-destructive/10 text-destructive border-destructive/30',                        Icone: XCircle },
  pos_venda:     { label: 'Pós-venda',     classe: 'bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/30',                   Icone: LifeBuoy },
  sem_interesse: { label: 'Sem interesse', classe: 'bg-muted text-muted-foreground border-border',                                     Icone: MinusCircle },
  indefinido:    { label: 'Indefinido',    classe: 'bg-muted text-muted-foreground border-border',                                     Icone: MinusCircle },
}

const DICA: Record<Resultado, string> = {
  venda: 'A conversa terminou em compra.',
  negociacao: 'Ainda em conversa: pediu orçamento, medida ou está decidindo.',
  perdida: 'O cliente sumiu ou desistiu depois de receber o preço.',
  pos_venda: 'Já é cliente: instalação, entrega, manutenção.',
  sem_interesse: 'Só curiosidade ou não era cliente de verdade.',
  indefinido: 'A conversa é curta demais para a IA dizer.',
}

const ORDEM: Resultado[] = ['venda', 'negociacao', 'perdida', 'pos_venda', 'sem_interesse', 'indefinido']


/** Só o rótulo da leitura da IA ("Negociando"), pra quem mostra em tooltip. */
export function rotuloClassificacao(lead: CrmLead): string | null {
  return ESTILO[(lead.classificacao_ia ?? '') as Resultado]?.label ?? null
}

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

  const { contagem, classificadas, pendentes, nHistoricas } = useMemo(() => {
    const comConversa = leads.filter(l => (l.resumo_conversa ?? '').trim().length >= 20)
    const nHistoricas = comConversa.filter(l => (l.status_lead ?? '').toLowerCase().trim() === 'historico').length
    const classificadas = comConversa.filter(l => !!l.classificacao_ia)
    const contagem = ORDEM.map(r => ({ r, n: classificadas.filter(l => l.classificacao_ia === r).length }))
      .filter(x => x.n > 0)
    return { contagem, classificadas, pendentes: comConversa.length - classificadas.length, nHistoricas }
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
  if (total === 0) return null

  const linhas: LinhaRanking[] = contagem
    .map(({ r, n }) => ({
      id: r, rotulo: ESTILO[r].label, cor: '', dica: DICA[r], n,
      pct: classificadas.length ? (n / classificadas.length) * 100 : 0, delta: null,
    }))
    .sort((a, b) => b.n - a.n)

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      {/* 11/12 (Lucca): mesmo padrão dos Insights — uma linha por situação, barra forte→fraca,
          clique abre as conversas com o motivo da IA (substitui os chips e o "Por que perdemos") */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Brain className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
        <h2 className="font-display text-sm font-semibold tracking-wide">Leitura das conversas</h2>
        <InfoTooltip label="" tip="O RESULTADO de cada conversa: virou venda, está negociando, foi perdida… Uma etiqueta por conversa, com o motivo numa frase. Use para saber como as vendas terminaram e quem dá pra recuperar." />
        <span className="ml-auto text-xs text-muted-foreground"
          title={nHistoricas > 0 ? `inclui ${nHistoricas} do histórico da loja` : undefined}>
          <span className="font-semibold tabular-nums text-foreground">{classificadas.length}</span> de {total} lidas
        </span>
        <button
          type="button"
          onClick={analisar}
          disabled={rodando}
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-60"
        >
          {rodando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {rodando
            ? (feitas > 0 ? `Analisando… ${feitas} prontas` : 'Analisando…')
            : pendentes > 0 ? `Analisar ${pendentes}` : 'Reanalisar'}
        </button>
      </div>

      {classificadas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          A IA lê cada conversa e diz se virou venda, está em negociação ou foi perdida — e o motivo.
          Clique em <strong>Analisar</strong> pra rodar sobre as conversas já registradas.
        </p>
      ) : (
        <RankingEtiquetas
          linhas={linhas}
          conversasDe={id => classificadas.filter(l => l.classificacao_ia === id)}
          fraseDe={l => l.classificacao_motivo}
          rotuloDelta=""
        />
      )}
    </div>
  )
}
