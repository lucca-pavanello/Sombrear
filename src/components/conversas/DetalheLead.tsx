import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Phone, X } from 'lucide-react'
import SeloStatus from '@/components/agente/SeloStatus'
import SeloTemperatura from '@/components/agente/SeloTemperatura'
import { normalizarTelefone, useCrmLeads, useOrcamentosIA, type CrmLead, type OrcamentoIA } from '@/hooks/useAgenteIA'
import { nomeDaConversa, telefoneLegivel, type Conversa } from '@/lib/conversas/lista'
import { cn, formatCurrency, formatDate, formatMedida } from '@/lib/utils'
import { BotaoIcone, Iniciais } from './pecas'
import { SeletorAtendente } from './Atendente'

/**
 * O que o dash já sabe de quem está do outro lado: temperatura, estágio, orçamentos da IA e o
 * desfecho. Tudo vem de `crm_sombrear_ia` e `orcamentos_sombrear_ia`, pelos mesmos hooks da aba
 * Agente IA (a consulta é a mesma, então abrir aqui não lê o banco de novo).
 */

const DESFECHO: Record<string, { rotulo: string; cor: string }> = {
  fechou: { rotulo: 'Fechou', cor: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  perdido: { rotulo: 'Não fechou', cor: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  sumiu: { rotulo: 'Sumiu', cor: 'border-border bg-muted/60 text-muted-foreground' },
}

/** o total de venda de um orçamento da IA: base + acabamento + colocação */
const totalDoOrcamento = (o: OrcamentoIA) => (o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0) + (o.valor_colocacao ?? 0)

function leadDaConversa(c: Conversa, leads: CrmLead[]): CrmLead | null {
  if (c.lead_id) { const l = leads.find(x => x.id === c.lead_id); if (l) return l }
  const porConversa = leads.find(x => x.id_conversa_chatwoot === String(c.conversa_id))
  if (porConversa) return porConversa
  const tel = normalizarTelefone(c.telefone)
  return tel ? leads.find(x => normalizarTelefone(x.whatsapp ?? x.identificador_usuario) === tel) ?? null : null
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  if (children == null || children === '' || children === false) return null
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium">{children}</dd>
    </div>
  )
}

/** seção no molde da MIP: título pequeno em caixa alta e uma linha separando da anterior */
function Secao({ titulo, extra, children }: { titulo: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-border px-5 py-4 first:border-t-0">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{titulo}</h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

export default function DetalheLead({ conversa, fechar, provisoria = false }: { conversa: Conversa; fechar: () => void; provisoria?: boolean }) {
  const navegar = useNavigate()
  const leads = useCrmLeads()
  const orcamentos = useOrcamentosIA()
  const lead = useMemo(() => leadDaConversa(conversa, leads.data ?? []), [conversa, leads.data])
  const doLead = useMemo(() => {
    if (!lead) return []
    const tel = normalizarTelefone(lead.whatsapp ?? lead.identificador_usuario)
    return (orcamentos.data ?? []).filter(o => o.cliente_id === lead.id || (!!tel && normalizarTelefone(o.identificador_whats) === tel))
  }, [lead, orcamentos.data])
  const desfecho = lead?.desfecho ? DESFECHO[lead.desfecho.toLowerCase().trim()] ?? { rotulo: lead.desfecho, cor: DESFECHO.sumiu.cor } : null

  const nome = lead?.nome?.trim() || nomeDaConversa(conversa)
  const tel = telefoneLegivel(conversa.telefone)

  return (
    <aside className="flex h-full min-h-0 flex-col" aria-label="Detalhes do cliente">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border px-5">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">Detalhes do cliente</h2>
        <BotaoIcone rotulo="Fechar detalhes" onClick={fechar}><X className="h-4 w-4" aria-hidden="true" /></BotaoIcone>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <Iniciais nome={nome} className="h-12 w-12 text-base" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{nome}</p>
            {lead?.origem && <span className="mt-1 inline-flex rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{lead.origem}</span>}
          </div>
        </div>

        {!provisoria && (
          <Secao titulo="Quem atende">
            <SeletorAtendente conversaId={conversa.conversa_id} variante="detalhe" />
          </Secao>
        )}

        <Secao titulo="Contato">
          <p className="flex items-center gap-2.5 text-sm tabular-nums">
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />{tel || 'Sem telefone'}
          </p>
        </Secao>

        {leads.isLoading ? (
          <Secao titulo="Lead">
            <div className="space-y-3" aria-busy="true" aria-label="Carregando o lead">
              {[70, 90, 55].map(w => <div key={w} style={{ width: `${w}%` }} className="h-4 rounded skeleton-shimmer" />)}
            </div>
          </Secao>
        ) : !lead ? (
          <Secao titulo="Lead">
            <p className="text-sm text-muted-foreground">
              {leads.isError
                ? 'Não deu para ler os dados do lead agora.'
                : 'A Amanda ainda não registrou este atendimento. O lead aparece aqui quando ela registrar.'}
            </p>
          </Secao>
        ) : (
          <>
            <Secao titulo="Lead">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <SeloTemperatura temperatura={lead.lead_temperatura} score={lead.lead_score} />
                <SeloStatus status={lead.status_lead} motivo={lead.status_motivo} />
              </div>
              <dl className="divide-y divide-border/50">
                <Campo rotulo="Interesse">{lead.modelo_interesse}</Campo>
                <Campo rotulo="Ambiente">{lead.ambiente}</Campo>
                <Campo rotulo="Medidas">{lead.medidas_coletadas}</Campo>
                <Campo rotulo="Cidade">{lead.cidade}</Campo>
                <Campo rotulo="Último valor">{lead.ultimo_valor_cotado}</Campo>
              </dl>
              {lead.lead_motivo && <p className="mt-2 rounded-lg bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">{lead.lead_motivo}</p>}
            </Secao>

            <Secao titulo="Orçamentos da IA" extra={doLead.length ? <span className="text-xs tabular-nums text-muted-foreground">{doLead.length}</span> : undefined}>
              {orcamentos.isLoading ? (
                <div className="h-4 w-3/5 rounded skeleton-shimmer" aria-busy="true" aria-label="Carregando orçamentos" />
              ) : !doLead.length ? (
                <p className="text-sm text-muted-foreground">Nenhum orçamento ainda.</p>
              ) : (
                <ul className="space-y-2">
                  {doLead.slice(0, 6).map(o => (
                    <li key={o.id} className="rounded-xl border border-border px-3 py-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">{[o.modelo, o.tecido].filter(Boolean).join(' · ') || 'Orçamento'}</span>
                        <span className="shrink-0 text-sm font-bold tabular-nums">{formatCurrency(totalDoOrcamento(o))}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                        {formatDate(o.created_at)}{o.largura && o.altura ? ` · ${formatMedida(o.largura, o.altura)}` : ''}{o.ambiente ? ` · ${o.ambiente}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {doLead.length > 6 && <p className="mt-2 text-[11px] text-muted-foreground">Mostrando os 6 mais recentes de {doLead.length}.</p>}
            </Secao>

            <Secao titulo="Desfecho">
              {!desfecho ? (
                <p className="text-sm text-muted-foreground">Ainda sem desfecho.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold', desfecho.cor)}>{desfecho.rotulo}</span>
                    {lead.desfecho_valor != null && lead.desfecho_valor > 0 && <span className="text-sm font-bold tabular-nums">{formatCurrency(lead.desfecho_valor)}</span>}
                    {lead.desfecho_em && <span className="text-[11px] tabular-nums text-muted-foreground">{formatDate(lead.desfecho_em)}</span>}
                  </div>
                  {lead.desfecho_motivo && <p className="text-xs text-muted-foreground">{lead.desfecho_motivo}</p>}
                  {lead.atendente && <p className="text-xs text-muted-foreground">Atendente: {lead.atendente}</p>}
                </div>
              )}
            </Secao>

            <div className="border-t border-border px-5 py-4">
              <button
                type="button" onClick={() => navegar('/agente-ia')}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-border text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                Abrir no Agente IA <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
