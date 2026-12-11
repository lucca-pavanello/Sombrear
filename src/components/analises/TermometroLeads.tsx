/**
 * A carteira — quem ainda dá pra vender.
 *
 * 12/2026 (Lucca: "um regaço, nada clean"): quatro números grandes em vez da legenda de
 * seis linhas (quentes, mornos, esfriaram = frio + gelado + descarte, já é cliente), uma
 * barra fina com a mesma divisão, e ao lado a lista de ação — quentes e mornos sem pedido,
 * do mais parado ao menos. Score médio e sensibilidade a preço foram para o ⓘ.
 */
import { Link } from 'react-router-dom'
import { ArrowRight, ExternalLink, Thermometer } from 'lucide-react'
import type { Termometro } from '@/lib/analises'
import type { CrmLead } from '@/hooks/useAgenteIA'
import { CHATWOOT_BASE_URL } from '@/lib/constants'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { cn } from '@/lib/utils'
import { SecaoAnalise } from './base'

/** É uma lista de ação, não um relatório. */
const MAX_PARADOS = 6

function linkChatwoot(l: CrmLead): string | null {
  if (!l.id_conta_chatwoot || !l.id_conversa_chatwoot) return null
  return `${CHATWOOT_BASE_URL}/app/accounts/${l.id_conta_chatwoot}/conversations/${l.id_conversa_chatwoot}`
}

const GRUPOS = [
  { id: 'quentes', rotulo: 'Quentes', ids: ['quente'], numero: 'text-red-600 dark:text-red-400', barra: 'bg-red-500' },
  { id: 'mornos', rotulo: 'Mornos', ids: ['morno'], numero: 'text-primary', barra: 'bg-primary' },
  { id: 'frios', rotulo: 'Esfriaram', ids: ['frio', 'gelado', 'descarte'], numero: 'text-foreground/60', barra: 'bg-muted-foreground/35' },
  { id: 'clientes', rotulo: 'Já é cliente', ids: ['ja_cliente'], numero: 'text-emerald-600 dark:text-emerald-400', barra: 'bg-emerald-500' },
] as const

export default function TermometroLeads({
  termometro, sensibilidade,
}: {
  termometro: Termometro
  sensibilidade: { nivel: string; rotulo: string; n: number }[]
}) {
  const { degraus, avaliados, total, scoreMedio, paradosQuentes } = termometro
  const grupos = GRUPOS.map((g) => {
    const n = degraus.filter((d) => (g.ids as readonly string[]).includes(d.id)).reduce((s, d) => s + d.n, 0)
    return { ...g, n, pct: avaliados ? (n / avaliados) * 100 : 0 }
  })

  const dica = [
    `${avaliados} de ${total} conversas do período têm temperatura (a Amanda calcula a cada conversa).`,
    'Esfriaram = frio + gelado + descarte.',
    scoreMedio !== null ? `Score médio: ${scoreMedio.toFixed(0)}/100.` : '',
    sensibilidade.some((s) => s.n > 0)
      ? `Sensibilidade a preço: ${sensibilidade.filter((s) => s.n > 0).map((s) => `${s.rotulo.toLowerCase()} ${s.n}`).join(', ')}.`
      : '',
  ].filter(Boolean).join(' ')

  return (
    <SecaoAnalise
      icone={Thermometer}
      titulo="A carteira"
      direita={<span className="text-[11px] text-muted-foreground"><InfoTooltip label="" tip={dica} /></span>}
    >
      {avaliados === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">Nenhuma conversa avaliada no período.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex flex-col justify-center">
            <div className="grid grid-cols-4 divide-x divide-border/70">
              {grupos.map((g) => (
                <div key={g.id} className="px-3 text-center first:pl-0 last:pr-0">
                  <p className={cn('font-display text-4xl font-bold leading-none tabular-nums', g.n === 0 ? 'text-muted-foreground/40' : g.numero)}>
                    {g.n}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-foreground/70">{g.rotulo}</p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">{g.pct.toFixed(0)}%</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex h-2.5 gap-[2px] overflow-hidden rounded-full" role="img" aria-label="Divisão da carteira">
              {grupos.filter((g) => g.n > 0).map((g) => (
                <div key={g.id} className={cn('h-full first:rounded-l-full last:rounded-r-full', g.barra)}
                  style={{ width: `${g.pct}%` }} title={`${g.rotulo}: ${g.n}`} />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
            <div className="mb-1.5 flex items-baseline justify-between px-1">
              <p className="text-xs font-semibold text-foreground/80">Esperando resposta</p>
              <span className="text-[11px] tabular-nums text-muted-foreground">{paradosQuentes.length} quentes e mornos</span>
            </div>
            {paradosQuentes.length === 0 ? (
              <p className="px-1 py-3 text-xs text-foreground/50">Ninguém quente esperando.</p>
            ) : (
              <ul className="divide-y divide-border/50">
                {paradosQuentes.slice(0, MAX_PARADOS).map(({ lead, dias }) => {
                  const link = linkChatwoot(lead)
                  return (
                    <li key={lead.id} className="flex items-center gap-2 px-1 py-1.5 text-xs">
                      <span className="truncate font-medium capitalize text-foreground/85">{(lead.nome ?? 'sem nome').toLowerCase()}</span>
                      <span className={cn('ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        dias >= 7 ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-muted text-muted-foreground')}>
                        {dias === 0 ? 'hoje' : `${dias}d`}
                      </span>
                      {link && (
                        <a href={link} target="_blank" rel="noopener noreferrer" title="Abrir a conversa no Chatwoot"
                          className="shrink-0 text-muted-foreground/60 transition-colors hover:text-primary">
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {paradosQuentes.length > MAX_PARADOS && (
              <Link to="/agente-ia" className="mt-1.5 inline-flex items-center gap-1 px-1 text-[11px] font-medium text-primary hover:underline">
                Ver os {paradosQuentes.length} no Agente IA <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}
    </SecaoAnalise>
  )
}
