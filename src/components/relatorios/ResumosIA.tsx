/**
 * A estante de resumos da IA — cada linha é um relatório pronto pra ler.
 *
 * Semanais e mensais chegam sozinhos (workflow n8n roda os números por código e
 * o Gemini escreve a prosa). Período avulso: a pessoa pede aqui e o resumo fica
 * pronto em cerca de 15 segundos — a lista se atualiza sozinha quando ele chega.
 */
import { useMemo, useState } from 'react'
import { AlertCircle, CalendarRange, ChevronDown, FileText, Loader2, Sparkles } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { Button, EmptyState } from '@/components/ui/primitives'
import DatePicker from '@/components/ui/DatePicker'
import { acharOrigem } from '@/components/agente/SeloOrigem'
import { acharTemperatura } from '@/components/agente/SeloTemperatura'
import {
  usePedidosPendentes, usePedirRelatorio, useRelatoriosIA,
  type KpisRelatorio, type RelatorioIA,
} from '@/hooks/useRelatoriosIA'

/**
 * DESIGN.md reserva emerald pra "fechado/ok" — um tipo de relatório não é um estado de
 * sucesso, então só semanal/mensal (categorias de verdade) ganham as duas cores
 * secundárias sancionadas (azul/violeta); ano e período avulso ficam neutros.
 */
const TIPO: Record<RelatorioIA['tipo'], { rotulo: string; classe: string }> = {
  semanal: { rotulo: 'Semana', classe: 'border-border bg-muted/60 text-muted-foreground' },
  mensal:  { rotulo: 'Mês',    classe: 'border-border bg-muted/60 text-foreground/70' },
  anual:   { rotulo: 'Ano',    classe: 'border-border bg-muted/60 text-muted-foreground' },
  custom:  { rotulo: 'Período', classe: 'border-border bg-muted/60 text-muted-foreground' },
}

/** Valor curto na linha (R$ 7.420, R$ 48,3 mil); o exato fica no title. */
function valorCurto(v: number) {
  if (v >= 10_000) return `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function fmtDia(iso: string) {
  const [, m, d] = iso.split('-')
  return `${Number(d)} ${MESES[Number(m) - 1] ?? m}`
}

function fmtPeriodo(inicio: string, fim: string) {
  const anoIni = inicio.slice(0, 4)
  const anoFim = fim.slice(0, 4)
  const sufixo = anoFim !== String(new Date().getFullYear()) ? ` ${anoFim.slice(2)}` : ''
  if (inicio === fim) return `${fmtDia(inicio)}${sufixo}`
  if (anoIni !== anoFim) return `${fmtDia(inicio)} ${anoIni.slice(2)} a ${fmtDia(fim)} ${anoFim.slice(2)}`
  return `${fmtDia(inicio)} a ${fmtDia(fim)}${sufixo}`
}

/**
 * Chave crua do relatório ("google_ads", "sem origem", "Google") → nome do canal, somando as
 * grafias do mesmo canal. Sem isso a linha lia "google (9) · google_ads (2)".
 */
function somarPorRotulo(mapa: Record<string, number> | undefined, rotulo: (k: string) => string) {
  const soma = new Map<string, number>()
  for (const [k, v] of Object.entries(mapa ?? {})) {
    if (!(v > 0)) continue
    const r = rotulo(k)
    soma.set(r, (soma.get(r) ?? 0) + v)
  }
  return [...soma.entries()].sort((a, b) => b[1] - a[1])
}
const rotuloOrigem = (k: string) => acharOrigem(k.trim().replace(/\s+/g, '_')).rotulo
const rotuloTemperatura = (k: string) => acharTemperatura(k).rotulo

/** Números do período em cards pequenos: só os que existem no relatório. */
function CardsKpi({ kpis }: { kpis: KpisRelatorio }) {
  const cards: { rotulo: string; valor: string; destaque?: boolean }[] = []
  const n = (v: number | null | undefined) => v != null && Number.isFinite(v)
  if (n(kpis.leads_novos)) cards.push({ rotulo: 'Leads novos', valor: String(kpis.leads_novos) })
  if (n(kpis.cotados)) cards.push({ rotulo: 'Orçados', valor: String(kpis.cotados) })
  if (n(kpis.fechados)) cards.push({ rotulo: 'Fecharam', valor: String(kpis.fechados), destaque: true })
  if (n(kpis.receita_fechada) && (kpis.receita_fechada ?? 0) > 0)
    cards.push({ rotulo: 'Receita', valor: formatCurrency(kpis.receita_fechada!), destaque: true })
  if (n(kpis.passados_pro_humano)) cards.push({ rotulo: 'Pro time', valor: String(kpis.passados_pro_humano) })
  if (n(kpis.perdidos_ou_sumiram)) cards.push({ rotulo: 'Perdidos', valor: String(kpis.perdidos_ou_sumiram) })
  if (n(kpis.aguardando_atendente_agora) && (kpis.aguardando_atendente_agora ?? 0) > 0)
    cards.push({ rotulo: 'Aguardando', valor: String(kpis.aguardando_atendente_agora) })
  if (n(kpis.sla_medio_horas)) cards.push({ rotulo: 'Resposta média', valor: `${kpis.sla_medio_horas}h` })
  if (cards.length === 0) return null

  const origens = somarPorRotulo(kpis.por_origem, rotuloOrigem)
  const temperaturas = somarPorRotulo(kpis.por_temperatura, rotuloTemperatura)

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap justify-center gap-2">
        {cards.map(c => (
          <div key={c.rotulo} className="min-w-[64px] rounded-lg border bg-background/60 px-2 py-1.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{c.rotulo}</p>
            <p className={cn('text-[13px] font-bold tabular-nums',
              c.destaque ? 'text-foreground' : 'text-foreground/75')}>{c.valor}</p>
          </div>
        ))}
      </div>
      {origens.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          <span className="font-semibold">Origem:</span>{' '}
          {origens.map(([k, v]) => `${k} (${v})`).join(' · ')}
        </p>
      )}
      {temperaturas.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          <span className="font-semibold">Temperatura:</span>{' '}
          {temperaturas.map(([k, v]) => `${k} (${v})`).join(' · ')}
        </p>
      )}
      {(kpis.objecoes_top?.length ?? 0) > 0 && (
        <p className="text-[11px] text-muted-foreground">
          <span className="font-semibold">Objeções:</span> {kpis.objecoes_top!.join(' · ')}
        </p>
      )}
    </div>
  )
}

/** 12/2026 (Lucca): os 5 mais recentes, e "ver mais 10" — igual às listas de conversas */
const RESUMOS_VISIVEIS = 5
const RESUMOS_POR_VEZ = 10

export default function ResumosIA({ className }: { className?: string }) {
  const { data: relatorios = [], isPending: isLoading, isError, refetch } = useRelatoriosIA()
  const { data: pendentes = [] } = usePedidosPendentes()
  const pedir = usePedirRelatorio()

  const [aberto, setAberto] = useState<string | null>(null)
  const [pedindo, setPedindo] = useState(false)
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const [qtd, setQtd] = useState(RESUMOS_VISIVEIS)

  const gerando = pendentes.length > 0

  const jaExiste = useMemo(
    () => relatorios.find(r => r.periodo_inicio === de && r.periodo_fim === ate),
    [relatorios, de, ate])

  async function gerar() {
    setAviso(null)
    if (!de || !ate) { setAviso('Escolha as duas datas.'); return }
    if (ate < de) { setAviso('A data final vem antes da inicial.'); return }
    if (jaExiste) {
      setAberto(jaExiste.id)
      // o resumo pedido pode estar além dos que aparecem: abre a lista até ele
      const pos = relatorios.indexOf(jaExiste)
      setQtd(q => Math.max(q, pos + 1))
      setPedindo(false)
      setAviso(null)
      return
    }
    try {
      await pedir.mutateAsync({ inicio: de, fim: ate })
      setPedindo(false)
      setDe(''); setAte('')
    } catch {
      setAviso('Não deu para pedir agora. Tente de novo em instantes.')
    }
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
        <div className="flex items-center gap-2 leading-none">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <h3 className="font-display text-sm font-semibold leading-none tracking-wide">Resumos da IA</h3>
          <span className="hidden text-xs leading-none text-muted-foreground sm:inline">
            escritos toda semana, ou do período que você pedir
          </span>
        </div>
        {!pedindo && (
          <Button variant="outline" size="sm" onClick={() => { setPedindo(true); setAviso(null) }} disabled={gerando}>
            <CalendarRange className="h-4 w-4" aria-hidden="true" />
            Gerar de um período
          </Button>
        )}
      </div>

      {pedindo && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/20 px-5 py-3">
          <DatePicker value={de} onChange={setDe} placeholder="De" className="w-36" />
          <DatePicker value={ate} onChange={setAte} placeholder="Até" min={de || undefined} className="w-36" />
          <Button onClick={gerar} loading={pedir.isPending}>
            {jaExiste ? 'Abrir o que já existe' : 'Gerar resumo'}
          </Button>
          <Button variant="ghost" onClick={() => { setPedindo(false); setAviso(null) }}>Cancelar</Button>
          {aviso && <span className="text-xs font-medium text-destructive">{aviso}</span>}
          {jaExiste && !aviso && (
            <span className="text-xs text-muted-foreground">Esse período já tem resumo pronto.</span>
          )}
        </div>
      )}

      {gerando && (
        <div className="flex items-center justify-center gap-2 border-b bg-primary/[0.04] px-5 py-2.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
          <p className="text-xs font-medium text-foreground/70">
            Escrevendo o resumo… fica pronto em alguns segundos e aparece aqui sozinho.
          </p>
        </div>
      )}

      {isLoading ? (
        // esqueleto da linha fechada, na mesma altura dela (DESIGN.md: nunca spinner no meio)
        <ul className="divide-y divide-border/50" aria-busy="true" aria-label="Carregando os resumos">
          {[0, 1, 2, 3].map(i => (
            <li key={i} className="flex items-center gap-3 px-5 py-3">
              <span className="h-4 w-12 shrink-0 rounded-full skeleton-shimmer" />
              <span className="flex h-[1lh] items-center text-sm"><span className="h-[0.7em] w-24 rounded skeleton-shimmer" /></span>
              <span className="flex h-[1lh] items-center text-sm"><span className="h-[0.7em] w-16 rounded skeleton-shimmer" /></span>
              <span className="hidden h-[1lh] flex-1 items-center text-xs sm:flex"><span className="h-[0.7em] w-2/3 rounded skeleton-shimmer" /></span>
            </li>
          ))}
        </ul>
      ) : isError && relatorios.length === 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-5 py-8 text-center">
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <p className="text-sm font-medium text-destructive">Não consegui ler os resumos agora.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar de novo</Button>
        </div>
      ) : relatorios.length === 0 ? (
        <EmptyState icon={FileText} titulo="Nenhum resumo ainda"
          dica="Os semanais entram sozinhos toda segunda de manhã. Se quiser um agora, peça um período acima."
          className="px-6 py-10" />
      ) : (
        <>
        <ul className="divide-y divide-border/50">
          {relatorios.slice(0, qtd).map(r => {
            const cfg = TIPO[r.tipo] ?? TIPO.custom
            const expandido = aberto === r.id
            const primeiraLinha = (r.texto ?? '').split('\n')[0]
            const receita = r.kpis?.receita_fechada
            const vendas = r.kpis?.fechados
            return (
              <li key={r.id}>
                <button type="button"
                  onClick={() => setAberto(expandido ? null : r.id)}
                  className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-primary/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                  aria-expanded={expandido}>
                  <span className={cn('inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none', cfg.classe)}>
                    {cfg.rotulo}
                  </span>
                  <span className="shrink-0 text-sm font-semibold leading-none tabular-nums">{fmtPeriodo(r.periodo_inicio, r.periodo_fim)}</span>
                  {/* o número do período já na linha fechada: dá pra comparar semanas sem abrir uma por uma */}
                  {receita != null && Number.isFinite(receita) && (
                    <span className={cn('shrink-0 text-sm font-bold leading-none tabular-nums',
                      receita > 0 ? 'text-foreground' : 'text-muted-foreground')}
                      title={receita > 0 ? formatCurrency(receita) : undefined}>
                      {receita > 0 ? valorCurto(receita) : 'sem venda'}
                    </span>
                  )}
                  {vendas != null && vendas > 0 && (
                    <span className="shrink-0 text-xs leading-none tabular-nums text-muted-foreground">
                      {vendas} venda{vendas > 1 ? 's' : ''}
                    </span>
                  )}
                  {!expandido && (
                    <span className="hidden min-w-0 flex-1 truncate text-xs leading-none text-muted-foreground sm:inline">{primeiraLinha}</span>
                  )}
                  <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform',
                    expandido && 'rotate-180')} aria-hidden="true" />
                </button>
                {expandido && (
                  <div className="border-t bg-muted/[0.15] px-5 py-4">
                    <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-foreground/85">
                      {r.texto || 'Este resumo veio sem texto.'}
                    </p>
                    {r.kpis && <CardsKpi kpis={r.kpis} />}
                    <p className="mt-3 text-center text-[10px] uppercase tracking-wider text-muted-foreground/60">
                      gerado em {new Date(r.gerado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {relatorios.length > RESUMOS_VISIVEIS && (
          <div className="flex items-center gap-4 border-t px-5 py-2.5 text-xs font-medium">
            {relatorios.length > qtd && (
              <button type="button" onClick={() => setQtd(q => q + RESUMOS_POR_VEZ)}
                className="text-primary hover:underline">
                Ver mais {Math.min(RESUMOS_POR_VEZ, relatorios.length - qtd)}
              </button>
            )}
            <span className="text-muted-foreground">{Math.min(qtd, relatorios.length)} de {relatorios.length}</span>
            {qtd > RESUMOS_VISIVEIS && (
              <button type="button" onClick={() => setQtd(RESUMOS_VISIVEIS)}
                className="text-muted-foreground hover:text-foreground">
                Mostrar menos
              </button>
            )}
          </div>
        )}
        </>
      )}
    </div>
  )
}
