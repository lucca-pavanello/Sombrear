import React, { useState, useRef, useEffect, useMemo } from 'react'
import {
  useCrmLeads, useOrcamentosIA, useOrcamentosChat, useAtendimentoPorLead, useMensagensForaDoHorario, useMarcarConvertido, useDefinirOrigem, estaComEquipe,
  isLeadHistorico, mapaLeadsPorTelefone, acharLeadPorTelefone, normalizarTelefone,
  STATUS_CONVERTIDO, type CrmLead, type OrcamentoIA,
} from '@/hooks/useAgenteIA'
import { useOrcamentos } from '@/hooks/useOrcamentos'
import { cn, formatCurrency, valorNumerico } from '@/lib/utils'
import { Button } from '@/components/ui/primitives'
import SeloOrigem, {
  ORIGENS, SEM_ORIGEM, CANAIS_DO_DADO, GOOGLE_SITE, acharOrigem, acharCanal, contarGoogleSite,
} from '@/components/agente/SeloOrigem'
import SeloStatus, { precisaDeHumano } from '@/components/agente/SeloStatus'
import SeloComEquipe from '@/components/agente/SeloComEquipe'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { useCountUp } from '@/hooks/useCountUp'
import {
  Bot, DollarSign, FileText, Moon, Users, CalendarCheck,
  ChevronDown, ChevronUp, ChevronsUpDown, ChevronRight,
  MessageSquare, CheckCircle2, Bell, Check, HandCoins,
  Clock, MessageCircle,  ChevronLeft,
  Minimize2, Maximize2, FilePlus2, ExternalLink, Headset, Eye,
  Search, X, Download,
} from 'lucide-react'
import { useConfigAutomacoes, useDefinirConfigAutomacao, IA_RESPONDE } from '@/hooks/useConfigAutomacoes'
import { Chave } from '@/components/agente/FollowupControle'
import DatePicker from '@/components/ui/DatePicker'
import AvisoErro from '@/components/shared/AvisoErro'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import NovoOrcamentoForm from '@/components/orcamentos/NovoOrcamentoForm'
import InsightsAmanda from '@/components/agente/InsightsAmanda'
import ClassificadorConversas, { SeloClassificacao, rotuloClassificacao } from '@/components/agente/ClassificadorConversas'
import { useProfile } from '@/hooks/useProfile'
import { ADMIN_EMAIL } from '@/lib/constants'
import { filterByPeriod } from '@/hooks/usePeriodFilter'
import { useToast } from '@/hooks/useToast'
import Toaster from '@/components/ui/Toaster'
import { HORA_INICIO, HORA_FIM, ESPERA_HORAS, LEADS_PAGE_SIZE, ORCS_PAGE_SIZE, MODELOS, CHATWOOT_BASE_URL } from '@/lib/constants'

/** quantas linhas cada lista mostra fechada */
const PREVIA_LISTA = 3

/** rodapé da lista fechada: abre a lista inteira, paginada */
function VerTodos({ total, rotulo, onClick }: { total: number; rotulo: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-b-xl border-t px-5 py-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground">
      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
      Ver {total === 1 ? '' : `todos os ${total} `}{rotulo}
    </button>
  )
}
import { tabela, segmentado, kpi, campoBusca } from '@/components/shared/estilos'
import { useDebounce } from '@/hooks/useDebounce'
import { exportCsv } from '@/lib/exportUtils'
import { ehConvertido, leadsQueCompraram, recebeuPreco } from '@/lib/analises/conversao'
import { chavePedido, dataVenda, ehTeste, ehVenda, receita } from '@/lib/analises/venda'
import { calcularFunilAtendimento } from '@/lib/analises/funilAtendimento'
import { FunilAtendimento } from '@/components/agente/FunilAtendimento'
import { diaDaCasa } from '@/lib/fusoCasa'

// ── Horário comercial ────────────────────────────────────────────────────────

function formatWaNumber(whatsapp: string): string {
  const digits = whatsapp.replace(/\D/g, '')
  return digits.startsWith('55') ? digits : `55${digits}`
}

function chatwootUrl(lead: CrmLead): string | null {
  if (!lead.id_conta_chatwoot || !lead.id_conversa_chatwoot) return null
  return `${CHATWOOT_BASE_URL}/app/accounts/${lead.id_conta_chatwoot}/conversations/${lead.id_conversa_chatwoot}`
}

// Monta o pré-preenchimento do NovoOrcamentoForm a partir de um lead do agente
function leadToOrcamentoInitial(l: CrmLead) {
  const medidas = l.medidas_coletadas?.match(/(\d+[.,]?\d*)\s*[x×]\s*(\d+[.,]?\d*)/i)
  const modeloMatch = MODELOS.find((m) => l.modelo_interesse?.toLowerCase().includes(m.toLowerCase()))
  const qtd = parseInt(l.quantidade ?? '', 10)
  // "R$ 1.234,56" → "1234.56" (pré-preenche o valor de venda com o último valor cotado pela IA)
  const valorCotado = l.ultimo_valor_cotado
    ? parseFloat(l.ultimo_valor_cotado.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'))
    : NaN
  return {
    valor_venda: Number.isFinite(valorCotado) && valorCotado > 0 ? String(valorCotado) : '',
    responsavel: 'Stella',
    cliente: l.nome ?? '',
    telefone: l.whatsapp ?? '',
    ambiente: l.ambiente ?? '',
    modelo: modeloMatch ?? MODELOS[0],
    tecido: l.tecido_cor ?? '',
    quantidade: Number.isInteger(qtd) && qtd >= 1 ? String(qtd) : '1',
    largura: medidas ? medidas[1].replace(',', '.') : '',
    altura: medidas ? medidas[2].replace(',', '.') : '',
    acabamentos: l.acabamento_desejado ?? '',
    observacoes: [
      'Criado a partir de lead do Agente IA (WhatsApp).',
      l.modelo_interesse && !modeloMatch ? `Modelo de interesse: ${l.modelo_interesse}` : null,
      l.medidas_coletadas && !medidas ? `Medidas coletadas: ${l.medidas_coletadas}` : null,
      l.ultimo_valor_cotado ? `Último valor cotado pela IA: ${l.ultimo_valor_cotado}` : null,
      l.precisa_instalacao ? `Instalação: ${l.precisa_instalacao}` : null,
      l.endereco_cep ? `CEP: ${l.endereco_cep}` : null,
    ].filter(Boolean).join('\n'),
  }
}

function isForaDoHorario(dateStr: string | null) {
  if (!dateStr) return false
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return false
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    weekday: 'short',
    hour12: false,
  }).formatToParts(d)
  const hour = parseInt(parts.find(p => p.type === 'hour')?.value ?? '0', 10)
  const weekday = parts.find(p => p.type === 'weekday')?.value?.toLowerCase() ?? ''
  const isWeekend = weekday.startsWith('sáb') || weekday.startsWith('dom')
  return isWeekend || hour < HORA_INICIO || hour >= HORA_FIM
}

function horasDecorridas(ts: string | null | undefined): number {
  if (!ts) return 0
  return (Date.now() - new Date(ts).getTime()) / (1000 * 60 * 60)
}

// ── Formatação ───────────────────────────────────────────────────────────────
function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
function fmtTime(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}
function fmtDiaMes(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
/** curto pra caber numa linha: "hoje 11:47", "ontem", "há 3 dias", senão dd/mm */
function fmtRelativo(iso: string | null) {
  if (!iso) return '—'
  const dia = diaDaCasa(iso)
  const hoje = diaDaCasa(new Date().toISOString())
  if (!dia || !hoje) return '—'
  const dias = Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000)
  if (dias <= 0) return `hoje ${fmtTime(iso)}`
  if (dias === 1) return 'ontem'
  if (dias < 7) return `há ${dias} dias`
  return fmtDiaMes(iso)
}

const PARTICULAS = new Set(['da', 'das', 'de', 'do', 'dos', 'e'])
/** "MARIA DA SILVA" → "Maria da Silva"; nome já em caixa mista fica como veio */
function nomeLegivel(nome: string | null) {
  const t = nome?.trim()
  if (!t) return 'Sem nome'
  if (t !== t.toLocaleUpperCase('pt-BR') || t === t.toLocaleLowerCase('pt-BR')) return t
  return t.toLocaleLowerCase('pt-BR').split(/\s+/)
    .map((p, i) => i > 0 && PARTICULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1))
    .join(' ')
}

// ── Sistema de cores de status (paleta da marca) ──────────────────────────────


/** viaVenda = achou uma venda fechada da LOJA (fora do chat) com o telefone deste lead. */
function isConvertido(s: string | null, viaVenda = false) {
  const v = s?.toLowerCase().trim() ?? ''
  return v === STATUS_CONVERTIDO || v === 'fechado' || viaVenda
}
function isAguardando(s: string | null) {
  // inclui o estágio "4" do agente: ele já fez o que podia, agora é humano
  return precisaDeHumano(s)
}

// ── Componentes auxiliares ───────────────────────────────────────────────────
const PERIODOS = [
  { value: 'todos',  label: 'Tudo' },
  { value: 'hoje',   label: 'Hoje' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes',    label: 'Mês' },
  { value: 'custom', label: 'Período' },
]

function PeriodTabs({
  value, onChange, customFrom, customTo, onFromChange, onToChange,
}: {
  value: string
  onChange: (v: string) => void
  customFrom: string
  customTo: string
  onFromChange: (v: string) => void
  onToChange: (v: string) => void
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className={segmentado.trilho}>
        {PERIODOS.map(({ value: v, label }) => (
          <button key={v} onClick={() => onChange(v)}
            className={cn(segmentado.item, value === v ? segmentado.ativo : segmentado.inativo)}>
            {label}
          </button>
        ))}
      </div>
      {value === 'custom' && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">De</span>
          <DatePicker value={customFrom} onChange={onFromChange} placeholder="Data inicial" max={customTo || undefined} />
          <span className="text-xs font-medium text-muted-foreground">até</span>
          <DatePicker value={customTo} onChange={onToChange} placeholder="Data final" min={customFrom || undefined} />
        </div>
      )}
    </div>
  )
}

function KpiCard({ label, value, icon: Icon, sub, attention, destaque, delay, forca = 'fraca' }: {
  label: string; value: string | number; icon: React.ElementType
  alcance?: boolean; attention?: boolean; destaque?: boolean; sub?: string; delay: number
  /** 11/12 (Lucca): a página começa forte e vai clareando — Operacional forte, Alcance fraco */
  forca?: 'forte' | 'fraca'
}) {
  // mesma composição do card da Lista de orçamentos: centrado, chip em cima.
  // Cartão neutro e número escuro: com 10 cards, fundo e número laranja em todos viravam
  // uma parede de cor e nada se destacava. A cor fica no ícone; o âmbar só no que pede ação.
  const tom = attention ? 'amber' : 'primario'
  return (
    <div
      className={cn('animate-in fade-in-0 slide-in-from-bottom-4 duration-500 hover:shadow-md cursor-default',
        kpi.cartao,
        forca === 'forte'
          ? 'border-primary/35 bg-primary/[0.09] dark:bg-primary/[0.14]'
          : 'border-primary/20 bg-primary/[0.045] dark:bg-primary/[0.07]')}
      style={{ animationFillMode: 'both', animationDelay: `${delay}ms` }}
    >
      <div className="flex flex-col items-center text-center gap-0.5">
        <div className={cn(kpi.chip, forca === 'forte' && !attention ? 'bg-primary text-primary-foreground' : kpi.chipCor[tom])}><Icon className="h-4 w-4" /></div>
        <p className={cn(kpi.rotulo, 'w-full')}>{label}</p>
        <p className={cn(kpi.valor, attention ? kpi.valorCor.amber : destaque ? kpi.valorCor.primario : kpi.valorCor.neutro, 'truncate')}>{value}</p>
        {sub && <p className={cn(kpi.sub, 'w-full')}>{sub}</p>}
      </div>
    </div>
  )
}

type LeadSortKey = 'created_at' | 'nome' | 'timestamp_ultima_msg' | 'valor' | 'status'
type LeadSort = { key: LeadSortKey; dir: 'asc' | 'desc' }

type OrcSort  = { key: 'created_at' | 'modelo' | 'valor'; dir: 'asc' | 'desc' }

/** Rótulo de cabeçalho que ordena a coluna; `discreto` = minúsculo, ao lado de outro */
function BotaoOrdenar({ rotulo, ativo, dir, onClick, discreto }: {
  rotulo: string; ativo: boolean; dir: 'asc' | 'desc'; onClick: () => void; discreto?: boolean
}) {
  return (
    <button type="button" onClick={onClick}
      className={cn('inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded',
        discreto && 'normal-case tracking-normal font-normal',
        ativo && 'text-foreground')}>
      {rotulo}
      {ativo
        ? (dir === 'asc' ? <ChevronUp className="h-3 w-3 text-primary" /> : <ChevronDown className="h-3 w-3 text-primary" />)
        : <ChevronsUpDown className="h-3 w-3 opacity-40" />}
    </button>
  )
}

/** Cabeçalho das listas do fim da página: título e contagem à esquerda, ações à direita */
function CabecalhoLista({ icone: Icone, titulo, total, aberto, onAlternar, children }: {
  icone: React.ElementType; titulo: string; total: number; aberto: boolean
  onAlternar: () => void; children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
      <h2 className="mr-auto">
        <button type="button" onClick={onAlternar} aria-expanded={aberto}
          className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
          <Icone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="font-display text-sm font-semibold tracking-wide">{titulo}</span>
          <span className="text-xs font-normal tabular-nums text-muted-foreground">{total}</span>
        </button>
      </h2>
      {children}
      <button type="button" onClick={onAlternar}
        aria-label={aberto ? 'Recolher a lista' : 'Abrir a lista inteira'} title={aberto ? 'Recolher' : 'Ver todos'}
        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        {aberto ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

// ── Componente principal ─────────────────────────────────────────────────────
/** Chip de canal: mostra quantos leads vieram dali e filtra a tela inteira */
function FiltroOrigem({ id, rotulo, total, ativo, onClick, divisao }: {
  id: string
  rotulo: string
  total: number
  ativo: boolean
  onClick: () => void
  /** só no Google + Site: quantos de cada um, pequeno, dentro do chip */
  divisao?: { google: number; site: number }
}) {
  const o = id === 'todas' ? null : acharOrigem(id)
  const Icone = o?.icone
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      title={divisao ? `Google ${divisao.google} · Site ${divisao.site}` : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all active:scale-95',
        ativo
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground',
      )}
    >
      {Icone && <Icone className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {rotulo}
      <span className={cn('tabular-nums', ativo ? 'text-primary' : 'text-foreground/45')}>{total}</span>
    </button>
  )
}

/** Rótulo de bloco do painel do lead — um estilo só pra todos */
/**
 * Liga/desliga a voz da IA sem desativar o workflow — desativar mataria o webhook e o
 * CRM pararia de receber as conversas. Em "só observando" ela continua registrando tudo.
 * Só admin vê (e a RLS de config_automacoes só deixa admin escrever).
 */
function InterruptorIA({ toast }: { toast: (t: 'success' | 'error' | 'info', m: string) => void }) {
  const { data: config } = useConfigAutomacoes()
  const { mutate: definir, isPending } = useDefinirConfigAutomacao()
  if (!config || config[IA_RESPONDE] == null) return null

  const respondendo = config[IA_RESPONDE] !== '0'
  const alternar = (ligar: boolean) => definir(
    { chave: IA_RESPONDE, valor: ligar ? '1' : '0' },
    {
      onSuccess: () => toast('success', ligar
        ? 'IA voltou a responder os clientes.'
        : 'IA em modo observação — segue registrando as conversas, sem responder.'),
      onError: (err) => toast('error', err instanceof Error ? err.message : 'Não consegui mudar o modo da IA.'),
    },
  )

  return (
    <div className={cn(
      'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 shadow-sm',
      respondendo ? 'bg-card' : 'border-amber-500/40 bg-amber-500/[0.07]',
    )}>
      <div className="flex items-center gap-2.5">
        <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
          respondendo ? 'bg-primary/10 text-primary' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400')}>
          {respondendo ? <Bot className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </div>
        <p className="flex items-center gap-1 text-sm font-semibold">
          {respondendo ? 'IA respondendo os clientes' : 'IA só observando'}
          <InfoTooltip label="" tip={respondendo
            ? 'Atende sozinha e passa pra equipe quando precisa. Desligar deixa a IA só registrando as conversas, sem responder ninguém.'
            : 'Recebe e registra as conversas no CRM, mas não responde ninguém.'} />
        </p>
      </div>
      <Chave ligado={respondendo} onChange={alternar} ocupado={isPending} />
    </div>
  )
}

function RotuloPainel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </p>
  )
}

/** Campo do painel: some quando está vazio, sem deixar buraco no grid */
function CampoLead({ rotulo, valor, destaque }: {
  rotulo: string
  valor: string | number | null | undefined
  destaque?: boolean
}) {
  if (valor == null || valor === '') return null
  // 11/12 (Lucca): ficha em linhas (rótulo à esquerda, valor à direita) no lugar da grade
  // centralizada, que cortava texto ("Interesse: rolo blackout quar…")
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-xs text-muted-foreground">{rotulo}</dt>
      <dd className={cn('min-w-0 text-right text-sm', destaque ? 'font-semibold tabular-nums' : 'font-medium')}>
        {valor}
      </dd>
    </div>
  )
}

export default function TabAgenteIA({ resetKey }: { resetKey?: number } = {}) {
  // isPending, não isLoading: se a 1ª leitura falha com a aba em segundo plano, o React Query pausa
  // a nova tentativa e isLoading vira false sem dado nenhum. A tela mostrava zeros como se fossem fato.
  const { data: leads = [], isPending: loadingCrm, isError: errorCrm, refetch: refetchCrm } = useCrmLeads()
  const { data: orcamentosIA = [], isPending: loadingOrc, isError: errorOrc, refetch: refetchOrc } = useOrcamentosIA()
  // orçamento mandado no chat, pela IA ou pela equipe (0026)
  const { data: orcamentosChat = [] } = useOrcamentosChat()
  const { data: atendimentoLista = [] } = useAtendimentoPorLead()
  const { data: msgsForaLista = [] } = useMensagensForaDoHorario()
  // Vendas REAIS da loja (Semanário/Acompanhar) — usadas só pra achar, pelo telefone,
  // um lead que fechou fora do chat (balcão, telefone) sem ninguém marcar "Converteu" nele.
  const { data: orcamentosLoja = [] } = useOrcamentos()
  const { mutate: marcarConvertido, isPending: marcando } = useMarcarConvertido()
  const { mutate: definirOrigem, isPending: salvandoOrigem } = useDefinirOrigem()
  const { toasts, toast, dismiss } = useToast()
  const { data: perfil } = useProfile()
  const ehAdmin = perfil?.email === ADMIN_EMAIL || perfil?.is_admin === true

  const [periodo, setPeriodo] = useState('todos')
  // filtro de canal: o gestor de tráfego entra por aqui
  const [origemFiltro, setOrigemFiltro] = useState('todas')
  const [busca, setBusca] = useState('')
  const buscaDebounced = useDebounce(busca, 220)
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [leadSort, setLeadSort] = useState<LeadSort>({ key: 'created_at', dir: 'desc' })
  const [orcSort,  setOrcSort]  = useState<OrcSort>({  key: 'created_at', dir: 'desc' })
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [mobileConfirmId, setMobileConfirmId] = useState<string | null>(null)
  const [leadsPage, setLeadsPage] = useState(1)
  const [orcsPage, setOrcsPage] = useState(1)
  // as duas listas abrem fechadas, mostrando só as 3 mais recentes; abertas, paginam de 12
  const [leadsCollapsed, setLeadsCollapsed] = useState(true)
  const [orcsCollapsed, setOrcsCollapsed] = useState(true)
  const [leadOrcamento, setLeadOrcamento] = useState<CrmLead | null>(null)
  const [orcFechado, setOrcFechado] = useState(false)

  // Orçamentos da IA indexados por lead (cliente_id FK + identificador_whats)
  const orcsPorLead = useMemo(() => {
    const map = new Map<string, OrcamentoIA[]>()
    const add = (key: string, o: OrcamentoIA) => {
      const arr = map.get(key)
      if (arr) { if (!arr.some(x => x.id === o.id)) arr.push(o) }
      else map.set(key, [o])
    }
    for (const o of orcamentosIA) {
      if (o.cliente_id) add(`id:${o.cliente_id}`, o)
      const wa = o.identificador_whats?.replace(/\D/g, '')
      if (wa) add(`wa:${wa}`, o)
    }
    return map
  }, [orcamentosIA])

  function orcsDoLead(lead: CrmLead): OrcamentoIA[] {
    const byId = orcsPorLead.get(`id:${lead.id}`) ?? []
    const wa = (lead.whatsapp ?? lead.identificador_usuario ?? '').replace(/\D/g, '')
    const byWa = wa ? (orcsPorLead.get(`wa:${wa}`) ?? []) : []
    const seen = new Set<string>()
    return [...byId, ...byWa].filter(o => (seen.has(o.id) ? false : (seen.add(o.id), true)))
  }

  /* De quem é cada orçamento — o caminho inverso de orcsDoLead */
  const leadPorOrc = useMemo(() => {
    const map = new Map<string, CrmLead>()
    for (const lead of leads) {
      for (const o of orcsDoLead(lead)) if (!map.has(o.id)) map.set(o.id, lead)
    }
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, orcsPorLead])

  const initialOrcamento = useMemo(
    () => (leadOrcamento ? leadToOrcamentoInitial(leadOrcamento) : undefined),
    [leadOrcamento]
  )

  // Reset pages when filters or sort changes
  useEffect(() => { setLeadsPage(1) }, [periodo, leadSort, customFrom, customTo, origemFiltro, buscaDebounced])
  useEffect(() => { setOrcsPage(1) }, [periodo, orcSort, customFrom, customTo])
  useEffect(() => { setExpandedId(null) }, [leadsPage])

  // Track first data load — skip count-up re-animation on period changes
  const hasLoadedRef = useRef(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  useEffect(() => {
    if (!loadingCrm && !loadingOrc && !hasLoadedRef.current) {
      hasLoadedRef.current = true
      const t = setTimeout(() => setHasLoaded(true), 1200)
      return () => clearTimeout(t)
    }
  }, [loadingCrm, loadingOrc])

  // Conversas históricas do WhatsApp da loja (status_lead='historico') existem para a
  // leitura da IA — ficam FORA dos KPIs, do funil e da lista da operação viva da Stella,
  // senão meses de conversa antiga distorceriam as métricas do atendimento atual.
  const { leadsVivos, historicos } = useMemo(() => ({
    leadsVivos: leads.filter(l => !isLeadHistorico(l)),
    historicos: leads.filter(isLeadHistorico),
  }), [leads])

  // Telefone → lead, pra achar quem fechou no balcão sem passar pelo botão "Converteu".
  const leadPorTelefone = useMemo(() => mapaLeadsPorTelefone(leads), [leads])
  // só venda feita no dia em que o lead chegou ou depois (src/lib/analises/conversao.ts)
  const convertidosPorTelefone = useMemo(
    () => leadsQueCompraram(orcamentosLoja, tel => acharLeadPorTelefone(leadPorTelefone, tel)),
    [orcamentosLoja, leadPorTelefone])

  // O período do lead é a ATIVIDADE (última mensagem), não a criação da linha:
  // um cliente antigo que volta a escrever hoje precisa aparecer em "hoje" — a linha
  // dele pode ter sido criada meses atrás (importação do histórico da loja).
  const dataAtividade = (l: CrmLead): string => {
    const ultima = l.timestamp_ultima_msg ? new Date(l.timestamp_ultima_msg).getTime() : NaN
    const criada = new Date(l.created_at).getTime()
    return Number.isFinite(ultima) && ultima > criada ? (l.timestamp_ultima_msg as string) : l.created_at
  }

  const doPeriodo = useMemo(
    () => filterByPeriod(leadsVivos, periodo, dataAtividade, customFrom || undefined, customTo || undefined),
    [leadsVivos, periodo, customFrom, customTo]
  )

  /* Quantos leads por canal — alimenta os chips e serve de leitura rápida */
  const porOrigem = useMemo(() => {
    const mapa = new Map<string, number>()
    for (const l of doPeriodo) {
      const id = acharCanal(l.origem).id
      mapa.set(id, (mapa.get(id) ?? 0) + 1)
    }
    return mapa
  }, [doPeriodo])
  const divisaoGoogleSite = useMemo(() => contarGoogleSite(doPeriodo, l => l.origem), [doPeriodo])

  const filtrados = useMemo(
    () => origemFiltro === 'todas'
      ? doPeriodo
      : doPeriodo.filter(l => acharCanal(l.origem).id === origemFiltro),
    [doPeriodo, origemFiltro]
  )
  // o chip de canal vale também para os orçamentos: o canal é o do lead dono do orçamento
  const orcFiltrados = useMemo(() => {
    const doPer = filterByPeriod(orcamentosIA, periodo, (o) => o.created_at, customFrom || undefined, customTo || undefined)
    if (origemFiltro === 'todas') return doPer
    return doPer.filter(o => acharCanal(leadPorOrc.get(o.id)?.origem).id === origemFiltro)
  }, [orcamentosIA, periodo, customFrom, customTo, origemFiltro, leadPorOrc])

  // KPIs
  const { aguardando, convertidos, comMedicao, foraLeads, foraMsgs, mensagensTotais, valorTotal } = useMemo(() => ({
    aguardando:      filtrados.filter((l) => isAguardando(l.status_lead)),
    convertidos:     filtrados.filter((l) => ehConvertido(l, convertidosPorTelefone)),
    // medição é da equipe: a Amanda não oferece horário de visita, então só vale o que a
    // equipe marcou no WhatsApp (resumo das conversas, 0027). Lucca, 02/10.
    comMedicao:      filtrados.filter((l) => !!l.medicao_equipe?.trim()),
    foraLeads:       filtrados.filter((l) => isForaDoHorario(l.created_at)),
    foraMsgs:        filtrados.filter((l) => isForaDoHorario(l.timestamp_ultima_msg)),
    mensagensTotais: filtrados.filter((l) => !!l.timestamp_ultima_msg).length,
    valorTotal:      orcFiltrados.reduce((s, o) =>
      s + (o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0) + (o.valor_colocacao ?? 0), 0),
  }), [filtrados, orcFiltrados, convertidosPorTelefone])

  // conversas que uma atendente assumiu: a IA está calada e quem toca é gente
  const comEquipe = useMemo(() => filtrados.filter(estaComEquipe), [filtrados])

  const idsConvertidos = useMemo(() => new Set(convertidos.map(l => l.id)), [convertidos])

  // Mensagens de clientes que chegaram fora do comercial no período (0028). Antes o card
  // contava leads cuja ÚLTIMA mensagem foi fora do horário, e passava do "Pessoas fora do
  // horário" sem explicação. "Na hora" = a Amanda respondeu em até 5 minutos.
  const msgsFora = useMemo(() => {
    const porId = new Map(leadsVivos.map(l => [l.id, l]))
    const doPer = filterByPeriod(msgsForaLista, periodo, (m) => m.recebida_em, customFrom || undefined, customTo || undefined)
      .filter(m => {
        const lead = m.lead_id ? porId.get(m.lead_id) : undefined
        return !!lead && (origemFiltro === 'todas' || acharCanal(lead.origem).id === origemFiltro)
      })
    const iaNaHora = doPer.filter(m => m.respondida_por === 'ia' && (m.minutos_ate_resposta ?? Infinity) <= 5).length
    return { total: doPer.length, iaNaHora }
  }, [msgsForaLista, leadsVivos, periodo, customFrom, customTo, origemFiltro])

  // Valor cotado: o ÚLTIMO orçamento de cada lead mandado no período, pela IA ou pela
  // equipe. Último, e não a soma, porque a loja reenvia o orçamento revisado e somar
  // contaria a mesma venda duas vezes. O canal segue o chip do topo.
  const cotacao = useMemo(() => {
    const porId = new Map(leadsVivos.map(l => [l.id, l]))
    const doPer = filterByPeriod(orcamentosChat, periodo, (o) => o.enviado_em, customFrom || undefined, customTo || undefined)
      .filter(o => {
        const lead = o.lead_id ? porId.get(o.lead_id) : undefined
        return !!lead && (origemFiltro === 'todas' || acharCanal(lead.origem).id === origemFiltro)
      })
    const ultimo = new Map<string, number>()
    const ia = new Set<string>()
    const equipe = new Set<string>()
    // a lista vem do mais novo para o mais antigo: o primeiro de cada lead é o último enviado
    for (const o of doPer) {
      const id = o.lead_id as string
      if (!ultimo.has(id)) ultimo.set(id, o.valor ?? 0)
      ;(o.autor === 'ia' ? ia : equipe).add(id)
    }
    let valor = 0
    for (const v of ultimo.values()) valor += v
    return { valor, leads: ultimo.size, ia: ia.size, equipe: equipe.size }
  }, [orcamentosChat, leadsVivos, periodo, customFrom, customTo, origemFiltro])
  // Quanto os convertidos do período realmente pagaram: as vendas da loja casadas pelo
  // telefone, feitas no dia em que o lead chegou ou depois (mesma regra do "Convertidos").
  // Quem foi marcado no botão "Converteu" sem venda lançada no Semanário soma zero aqui.
  const { valorFechado, pedidosFechados } = useMemo(() => {
    let total = 0
    const pedidos = new Set<string>()
    for (const o of orcamentosLoja) {
      if (!ehVenda(o) || ehTeste(o)) continue
      const lead = acharLeadPorTelefone(leadPorTelefone, o.telefone)
      if (!lead || !idsConvertidos.has(lead.id)) continue
      const diaVenda = diaDaCasa(dataVenda(o))
      const diaLead = diaDaCasa(lead.created_at)
      if (!diaVenda || !diaLead || diaVenda < diaLead) continue
      total += receita(o)
      pedidos.add(chavePedido(o))
    }
    return { valorFechado: total, pedidosFechados: pedidos.size }
  }, [orcamentosLoja, leadPorTelefone, idsConvertidos])

  // Funil do atendimento (02/10): cada etapa com o seu dono, cada lead uma vez por etapa.
  // Mesmo conjunto de leads dos KPIs (período + canal).
  const funil = useMemo(() => calcularFunilAtendimento({
    leads: filtrados,
    atendimento: new Map(atendimentoLista.map(a => [a.lead_id, a])),
    orcamentosChat,
    idsConvertidos,
    vendaNoFechamento: convertidosPorTelefone,
    cotouForaDoChat: l => recebeuPreco(l.ultimo_valor_cotado) || orcsDoLead(l).length > 0,
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [filtrados, atendimentoLista, orcamentosChat, idsConvertidos, convertidosPorTelefone, orcsPorLead])

  const animLeads      = useCountUp(filtrados.length, 700, hasLoaded, resetKey)
  const animConv       = useCountUp(convertidos.length, 750, hasLoaded, resetKey)
  const animValor      = useCountUp(cotacao.valor, 900, hasLoaded, resetKey)
  const animMed        = useCountUp(comMedicao.length, 750, hasLoaded, resetKey)
  const animForaLeads  = useCountUp(foraLeads.length, 700, hasLoaded, resetKey)
  const animMsgs       = useCountUp(mensagensTotais, 750, hasLoaded, resetKey)
  const animForaMsgs   = useCountUp(msgsFora.total, 700, hasLoaded, resetKey)
  const animFechado    = useCountUp(valorFechado, 900, hasLoaded, resetKey)
  const animComEquipe  = useCountUp(comEquipe.length, 700, hasLoaded, resetKey)

  const alcanceKpis = [
    { label: 'Pessoas respondidas',      value: Math.round(animLeads),     icon: Users,         alcance: true,  sub: 'atendidas pelo agente' },
    { label: 'Pessoas fora do horário',  value: Math.round(animForaLeads), icon: Moon,          alcance: true,  sub: 'entraram fora do comercial' },
    { label: 'Com conversa',             value: Math.round(animMsgs),      icon: MessageSquare, alcance: true,  sub: 'leads que trocaram mensagem' },
    { label: 'Msgs fora do horário',     value: Math.round(animForaMsgs),  icon: MessageCircle, alcance: true,
      sub: msgsFora.total > 0 ? `a Amanda respondeu ${msgsFora.iaNaHora} na hora` : 'de clientes, fora do comercial' },
  ]

  // 01/10 (Lucca): o Operacional fica no que diz resultado. "Aguardando atendimento" já tem
  // a faixa logo acima, e "Em espera" repetia a mesma ideia; o valor fechado entra ao lado
  // do cotado, porque o que a loja quer saber é quanto rendeu, não só quanto foi orçado.
  const opKpis: { label: string; value: string | number; icon: React.ElementType; sub: string; destaque?: boolean }[] = [
    { label: 'Convertidos',            value: Math.round(animConv),    icon: CheckCircle2,  sub: `de ${filtrados.length} leads` },
    { label: 'Valor fechado',          value: valorFechado > 0 ? formatCurrency(animFechado) : '—', icon: HandCoins, destaque: true,
      sub: pedidosFechados > 0 ? `${pedidosFechados} pedido${pedidosFechados !== 1 ? 's' : ''} lançado${pedidosFechados !== 1 ? 's' : ''}` : 'nenhuma venda lançada' },
    { label: 'Valor cotado',           value: cotacao.valor > 0 ? formatCurrency(animValor) : '—', icon: DollarSign,
      sub: cotacao.leads > 0 ? `${cotacao.leads} lead${cotacao.leads !== 1 ? 's' : ''} · IA ${cotacao.ia} · equipe ${cotacao.equipe}` : 'nenhum orçamento no período' },
    { label: 'Medições agendadas',     value: Math.round(animMed),     icon: CalendarCheck,
      sub: comMedicao.length > 0 ? 'marcadas pela equipe' : 'nenhuma no período' },
    { label: 'Com a equipe',           value: Math.round(animComEquipe), icon: Headset, sub: 'atendimento humano assumiu' },
  ]

  /**
   * Busca só da TABELA — de propósito não entra nos KPIs, no funil nem no card da Amanda.
   * Procurar um cliente é navegação; se mexesse nos indicadores, o número do funil mudaria
   * enquanto alguém digita, o que não faz sentido nenhum.
   *
   * Telefone casa por dígitos normalizados: quem digita "17 99704-1997" precisa achar o
   * lead gravado como "5517997041997".
   */
  const leadsVisiveis = useMemo(() => {
    const termo = buscaDebounced.trim().toLowerCase()
    if (!termo) return filtrados
    const digitos = termo.replace(/\D/g, '')
    return filtrados.filter(l => {
      if (digitos.length >= 4 && normalizarTelefone(l.whatsapp).includes(normalizarTelefone(digitos))) return true
      return [l.nome, l.modelo_interesse, l.ambiente, l.tecido_cor]
        .some(v => v?.toLowerCase().includes(termo))
    })
  }, [filtrados, buscaDebounced])

  const sortedLeads = useMemo(() => {
    const sinal = leadSort.dir === 'asc' ? 1 : -1
    return [...leadsVisiveis].sort((a, b) => {
      // quem está esperando atendimento humano fica no topo, acima de qualquer ordenação
      // escolhida: é fila de gente esperando, não preferência de visualização
      const wa = isAguardando(a.status_lead) ? -1 : 0
      const wb = isAguardando(b.status_lead) ? -1 : 0
      if (wa !== wb) return wa - wb

      // Valor é número disfarçado de texto — comparar como string colocaria
      // "R$ 1.100,00" antes de "R$ 900,00". Sem valor vai sempre pro fim, nas duas
      // direções: linha vazia no topo não é informação, é ruído.
      if (leadSort.key === 'valor') {
        const av = valorNumerico(a.ultimo_valor_cotado)
        const bv = valorNumerico(b.ultimo_valor_cotado)
        if (Number.isNaN(av) && Number.isNaN(bv)) return 0
        if (Number.isNaN(av)) return 1
        if (Number.isNaN(bv)) return -1
        return (av - bv) * sinal
      }

      let av: string, bv: string
      if (leadSort.key === 'nome') { av = a.nome ?? ''; bv = b.nome ?? '' }
      else if (leadSort.key === 'timestamp_ultima_msg') { av = a.timestamp_ultima_msg ?? ''; bv = b.timestamp_ultima_msg ?? '' }
      else if (leadSort.key === 'status') { av = a.status_lead ?? ''; bv = b.status_lead ?? '' }
      else { av = a.created_at; bv = b.created_at }

      // Datas são ISO, então comparação de string funciona e é mais barata. Texto vai de
      // localeCompare, senão acento e caixa ordenam errado ("Ângela" caía depois de "Zeca").
      const ehData = leadSort.key === 'created_at' || leadSort.key === 'timestamp_ultima_msg'
      const cmp = ehData
        ? (av < bv ? -1 : av > bv ? 1 : 0)
        : av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
      return cmp * sinal
    })
  }, [leadsVisiveis, leadSort])

  const sortedOrcs = useMemo(() => {
    return [...orcFiltrados].sort((a, b) => {
      let av: string | number, bv: string | number
      if (orcSort.key === 'modelo') { av = a.modelo ?? ''; bv = b.modelo ?? '' }
      else if (orcSort.key === 'valor') {
        av = (a.valor_venda_total_base ?? 0) + (a.valor_venda_acabamento_total ?? 0) + (a.valor_colocacao ?? 0)
        bv = (b.valor_venda_total_base ?? 0) + (b.valor_venda_acabamento_total ?? 0) + (b.valor_colocacao ?? 0)
      } else { av = a.created_at; bv = b.created_at }
      if (av < bv) return orcSort.dir === 'asc' ? -1 : 1
      if (av > bv) return orcSort.dir === 'asc' ? 1 : -1
      return 0
    })
  }, [orcFiltrados, orcSort])

  const totalLeadPages = Math.ceil(sortedLeads.length / LEADS_PAGE_SIZE)
  const paginatedLeads = useMemo(
    () => leadsCollapsed
      ? sortedLeads.slice(0, PREVIA_LISTA)
      : sortedLeads.slice((leadsPage - 1) * LEADS_PAGE_SIZE, leadsPage * LEADS_PAGE_SIZE),
    [sortedLeads, leadsPage, leadsCollapsed]
  )

  const totalOrcPages = Math.ceil(sortedOrcs.length / ORCS_PAGE_SIZE)
  const paginatedOrcs = useMemo(
    () => orcsCollapsed
      ? sortedOrcs.slice(0, PREVIA_LISTA)
      : sortedOrcs.slice((orcsPage - 1) * ORCS_PAGE_SIZE, orcsPage * ORCS_PAGE_SIZE),
    [sortedOrcs, orcsPage, orcsCollapsed]
  )

  /**
   * Exporta o que está na tela DEPOIS de período, canal, busca e ordenação — e todas as
   * páginas, não só a atual. Exportar a página é o erro clássico aqui: quem filtra "Google"
   * quer os 17, que hoje estão espalhados em 5 páginas de 20.
   */
  function exportarLeads() {
    if (!sortedLeads.length) return
    const canal = origemFiltro === 'todas' ? 'todos-canais' : origemFiltro
    const hoje = new Date().toISOString().slice(0, 10)
    exportCsv(`leads-${canal}-${hoje}.csv`, sortedLeads.map(l => ({
      entrada: new Date(l.created_at).toLocaleDateString('pt-BR'),
      nome: l.nome ?? '',
      origem: acharOrigem(l.origem).rotulo,
      whatsapp: l.whatsapp ?? '',
      modelo: l.modelo_interesse ?? '',
      ambiente: l.ambiente ?? '',
      ultimo_valor: l.ultimo_valor_cotado ?? '',
      ultima_mensagem: l.timestamp_ultima_msg ? new Date(l.timestamp_ultima_msg).toLocaleString('pt-BR') : '',
      status: l.status_lead ?? '',
    })))
    toast('success', `${sortedLeads.length} lead${sortedLeads.length !== 1 ? 's' : ''} exportado${sortedLeads.length !== 1 ? 's' : ''}.`)
  }

  // ── Th helpers ───────────────────────────────────────────────────────────────
  function ordenarLeads(k: LeadSortKey) {
    setLeadSort(s => s.key === k ? { key: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' })
  }

  function LeadTh({ label, k, align = 'left' }: { label: string; k: LeadSortKey; align?: 'left' | 'right' }) {
    return (
      <th className={cn(tabela.th, align === 'right' ? 'text-right' : 'text-left')}>
        <BotaoOrdenar rotulo={label} ativo={leadSort.key === k} dir={leadSort.dir} onClick={() => ordenarLeads(k)} />
      </th>
    )
  }

  function OrcTh({ label, k, align = 'left' }: { label: string; k: OrcSort['key']; align?: 'left' | 'right' }) {
    return (
      <th className={cn(tabela.th, align === 'right' ? 'text-right' : 'text-left')}>
        <BotaoOrdenar rotulo={label} ativo={orcSort.key === k} dir={orcSort.dir}
          onClick={() => setOrcSort(s => s.key === k ? { key: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' })} />
      </th>
    )
  }

  // esqueleto com a forma e a ordem reais (padrão EsqueletoVisaoGeral do Garimpo):
  // interruptor, filtro, os dois grupos de KPI, funil e a lista
  if (loadingCrm || loadingOrc) {
    const linha = (fonte: string, largura: string) => (
      <span className={cn('flex h-[1lh] items-center', fonte)}><span className={cn('h-[0.7em] rounded skeleton-shimmer', largura)} /></span>
    )
    const cartaoKpi = (i: number) => (
      <div key={i} className={cn(kpi.cartao, kpi.acento.neutro, 'flex flex-col items-center gap-0.5 text-center')}>
        <span className={cn(kpi.chip, 'h-7 w-7 skeleton-shimmer')} />
        {linha(kpi.rotulo, 'w-24')}
        <span className={cn(kpi.valor, 'flex h-[1lh] items-center')}><span className="h-[0.8em] w-12 rounded skeleton-shimmer" /></span>
        {linha(kpi.sub, 'w-20')}
      </div>
    )
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Carregando o Agente IA">
        {ehAdmin && <div className="h-[66px] rounded-xl border bg-card shadow-sm" />}
        <div className="flex flex-col items-center gap-3">
          <span className="h-9 w-72 rounded-xl skeleton-shimmer" />
          <span className="h-[26px] w-96 max-w-full rounded-full skeleton-shimmer" />
        </div>
        <div className="space-y-3">
          {linha('text-[10px]', 'w-20')}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map(cartaoKpi)}</div>
          {linha('pt-1 text-[10px]', 'w-28')}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(cartaoKpi)}</div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          {linha('mb-3 text-sm', 'w-72 max-w-full')}
          <div className="grid grid-cols-[1fr_4.5rem_1fr] items-center gap-x-2 gap-y-2 sm:grid-cols-[1fr_9rem_1fr] sm:gap-x-3">
            {linha('text-[10px]', 'w-20')}<span />{linha('text-[10px] justify-end', 'w-14')}
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="contents">
                <div className="h-6 rounded-md skeleton-shimmer" />
                {linha('text-xs justify-center', 'w-16')}
                <div className="h-6 rounded-md skeleton-shimmer" />
              </div>
            ))}
          </div>
        </div>
        <div className="h-96 rounded-xl border bg-card shadow-sm" />
      </div>
    )
  }

  // sem nenhuma conversa lida, só o erro: os KPIs mostrariam zero como se fosse verdade
  if (errorCrm && leads.length === 0) {
    return (
      <div className="space-y-5">
        {ehAdmin && <InterruptorIA toast={toast} />}
        <AvisoErro mensagem="Não consegui ler as conversas agora." aoTentar={() => void refetchCrm()} className="py-8" />
        <Toaster toasts={toasts} onDismiss={dismiss} />
      </div>
    )
  }

  return (
    <div className="space-y-5">

      {ehAdmin && <InterruptorIA toast={toast} />}

      {/* erro com dado velho em cache: o aviso vai no topo, por cima do dado (antes ficava
          lá embaixo, junto da tabela, e os números de cima pareciam frescos) */}
      {errorCrm && (
        <AvisoErro mensagem="Não consegui atualizar as conversas agora. Mostrando o que foi lido por último."
          aoTentar={() => void refetchCrm()} />
      )}

      {/* ── Período e canal no topo: eles controlam a página inteira (KPIs, funil, leitura
           da IA, insights e as listas). No meio da página, quem trocava o período não via
           os números de cima mudarem. ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex">
          <PeriodTabs
            value={periodo}
            onChange={(v) => { setPeriodo(v); if (v !== 'custom') { setCustomFrom(''); setCustomTo('') } }}
            customFrom={customFrom}
            customTo={customTo}
            onFromChange={setCustomFrom}
            onToChange={setCustomTo}
          />
        </div>

        {/* O rótulo existe porque sem ele os chips passavam por legenda de cor: têm a mesma
            aparência dos selos de origem das linhas, que são só leitura. Gente abria a tela
            querendo "ver só os do Google" e não percebia que era só clicar. */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs font-medium text-muted-foreground">Canal:</span>
          <FiltroOrigem id="todas" rotulo="Todos os canais" total={doPeriodo.length}
            ativo={origemFiltro === 'todas'} onClick={() => setOrigemFiltro('todas')} />
          {[...CANAIS_DO_DADO, SEM_ORIGEM]
            .filter(o => (porOrigem.get(o.id) ?? 0) > 0)
            .map(o => (
              <FiltroOrigem key={o.id} id={o.id} rotulo={o.rotulo} total={porOrigem.get(o.id) ?? 0}
                ativo={origemFiltro === o.id} onClick={() => setOrigemFiltro(o.id)}
                divisao={o.id === GOOGLE_SITE.id ? divisaoGoogleSite : undefined} />
            ))}
        </div>
      </div>

      {/* ── Quem espera gente agora: o que pede ação vem antes de qualquer número ── */}
      {aguardando.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 flex items-center gap-3">
          <Bell className="h-4 w-4 text-amber-500 shrink-0 animate-pulse" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">
              {aguardando.length} lead{aguardando.length !== 1 ? 's' : ''} aguardando atendimento humano
            </p>
          </div>
          <button type="button"
            onClick={() => { setLeadsCollapsed(false); setLeadsPage(1); setTimeout(() => document.getElementById('leads-agente')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }}
            className="shrink-0 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-400">
            Ver na lista →
          </button>
        </div>
      )}

      {/* ── KPIs: o Operacional lidera (Aguardando e Em espera em âmbar); o Alcance, volume
           do que a IA atendeu, vem depois. Mesmos cards, mesma cascata e contagem. ── */}
      <div key={periodo} className="space-y-3 animate-in fade-in-0 duration-200">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60 px-0.5">Operacional</p>
        <div className="kpi-cascade grid grid-cols-2 gap-3 lg:grid-cols-5">
          {opKpis.map(({ label, value, icon, destaque, sub }, i) => (
            <KpiCard key={label} label={label} value={value} icon={icon}
              destaque={destaque} sub={sub} delay={i * 80} forca="forte" />
          ))}
        </div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60 px-0.5 pt-1">Alcance do Agente</p>
        <div className="kpi-cascade grid grid-cols-2 gap-3 lg:grid-cols-4">
          {alcanceKpis.map(({ label, value, icon, alcance, sub }, i) => (
            <KpiCard key={label} label={label} value={value} icon={icon}
              alcance={alcance} sub={sub} delay={i * 80 + 480} />
          ))}
        </div>
      </div>

      {/* ── Funil de conversão ── */}
      <FunilAtendimento funil={funil} />

      {/* ── Veredito da IA por conversa (venda / negociação / perdida + motivo) ──
           inclui as históricas de propósito: são o material mais rico de leitura */}
      <ClassificadorConversas leads={[...filtrados, ...historicos]} toast={toast} />

      {/* ── Insights da Amanda: o que trava os clientes, contado por etiqueta ──
           recebe `leads` cru de propósito: o card tem base própria (aplica período e
           canal, mas não o corte de funil do isLeadHistorico) — o porquê está no arquivo */}
      <InsightsAmanda
        leads={leads}
        periodo={periodo}
        customFrom={customFrom || undefined}
        customTo={customTo || undefined}
        origemFiltro={origemFiltro}
        idOrigem={(l) => acharCanal(l.origem).id}
        compraram={convertidosPorTelefone}
        toast={toast}
      />


      {/* ── Tabela de Leads ── */}
      <div id="leads-agente" className="scroll-mt-20 rounded-xl border bg-card shadow-sm">
        <CabecalhoLista
          icone={Bot}
          titulo="Leads"
          total={leadsVisiveis.length}
          aberto={!leadsCollapsed}
          onAlternar={() => { setLeadsCollapsed(v => !v); setLeadsPage(1) }}
        >
          {/* O eco do canal existe porque o filtro vive ACIMA do card — quem chega aqui
              vendo 17 linhas em vez de 87 não tinha como saber por quê, nem como voltar. */}
          {origemFiltro !== 'todas' && (
            <button
              type="button"
              onClick={() => setOrigemFiltro('todas')}
              title="Remover o filtro de canal"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-muted/40"
            >
              {acharOrigem(origemFiltro).rotulo}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" aria-hidden="true" />
            <input
              type="search"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Nome ou telefone…"
              aria-label="Buscar lead por nome ou telefone"
              className={cn(campoBusca, 'py-1.5')}
            />
          </div>
          <button
            type="button"
            onClick={exportarLeads}
            disabled={leadsVisiveis.length === 0}
            title="Baixar em CSV tudo que está filtrado, não só esta página"
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-muted/40 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
        </CabecalhoLista>

        {(
          <>

            {leadsVisiveis.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted/60">
                <Bot className="h-6 w-6 text-muted-foreground/50" />
              </div>
              <p className="text-sm font-medium">
                {buscaDebounced ? 'Nenhum lead encontrado' : 'Nenhum lead aqui'}
              </p>
              <p className="text-sm text-muted-foreground">
                {buscaDebounced
                  ? `Nada casa com "${buscaDebounced}"${origemFiltro !== 'todas' ? ` no canal ${acharOrigem(origemFiltro).rotulo}` : ''}.`
                  : leads.length > 0 ? 'Tente outro período ou canal.' : 'Quando alguém falar com a Amanda no WhatsApp, aparece aqui na hora.'}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className={tabela.theadRow}>
                      {/* Cliente ordena por nome; "entrada" (a data da linha de baixo) volta à ordem padrão */}
                      <th className={cn(tabela.th, 'text-left')}>
                        <span className="inline-flex items-center gap-2">
                          <BotaoOrdenar rotulo="Cliente" ativo={leadSort.key === 'nome'} dir={leadSort.dir} onClick={() => ordenarLeads('nome')} />
                          <BotaoOrdenar rotulo="entrada" ativo={leadSort.key === 'created_at'} dir={leadSort.dir} onClick={() => ordenarLeads('created_at')} discreto />
                        </span>
                      </th>
                      <th className={cn(tabela.th, 'text-left')}>Interesse</th>
                      <LeadTh label="Último valor" k="valor" align="right" />
                      <LeadTh label="Última msg" k="timestamp_ultima_msg" />
                      <LeadTh label="Situação" k="status" />
                      <th className={cn(tabela.th, 'text-right')}><span className="sr-only">Ações</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLeads.map((lead, rowIdx) => {
                      const conv      = isConvertido(lead.status_lead, convertidosPorTelefone.has(lead.id))
                      const foraMsg   = isForaDoHorario(lead.timestamp_ultima_msg)
                      const foraEntr  = isForaDoHorario(lead.created_at)
                      const expanded  = expandedId === lead.id
                      const emEspera  = !conv && horasDecorridas(lead.timestamp_ultima_msg) > ESPERA_HORAS
                      const origem    = acharOrigem(lead.origem)
                      const IconeOrigem = origem.icone
                      const leituraIA = rotuloClassificacao(lead)
                      const valorNum  = lead.ultimo_valor_cotado ? parseFloat(lead.ultimo_valor_cotado) : NaN
                      const valorTxt  = !Number.isNaN(valorNum) ? formatCurrency(valorNum) : (lead.ultimo_valor_cotado ?? null)

                      return (
                        <React.Fragment key={lead.id}>
                          <tr
                            className={cn(
                              'border-b last:border-0 transition-colors cursor-pointer',
                              conv && 'opacity-60',
                              // sem banho âmbar na linha (01/10, Lucca: lista colorida demais): quem
                              // pede humano já tem o selo de status em âmbar e sobe pro topo da lista
                              expanded ? 'bg-muted/30'
                                : rowIdx % 2 === 1 ? 'bg-muted/[0.15]' : '',
                              expanded ? '' : 'hover:bg-muted/30',
                            )}
                            onClick={() => setExpandedId(expanded ? null : lead.id)}
                          >
                            <td className="px-4 py-2">
                              <span className="flex max-w-[15rem] items-center gap-1.5">
                                <span className={cn('truncate font-semibold', !lead.nome && 'font-normal text-muted-foreground')} title={lead.nome ?? undefined}>
                                  {nomeLegivel(lead.nome)}
                                </span>
                                {estaComEquipe(lead) && (
                                  <span title="Com a equipe: uma atendente assumiu esta conversa e a IA não responde aqui"
                                    aria-label="Com a equipe" className="shrink-0 text-muted-foreground">
                                    <Headset className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                                {/* clicar no ícone filtra por aquele canal — o gesto de quem quer "só os do Google" */}
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setOrigemFiltro(acharCanal(lead.origem).id) }}
                                  title={`${lead.origem_campanha ? `${origem.rotulo} · ${lead.origem_campanha}` : origem.rotulo} — ver só os leads deste canal`}
                                  aria-label={`Ver só os leads de ${acharCanal(lead.origem).rotulo}`}
                                  className="rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                                >
                                  <IconeOrigem className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <span title={`Entrou em ${fmtDate(lead.created_at)} às ${fmtTime(lead.created_at)}`}>
                                  entrou {fmtDiaMes(lead.created_at)}
                                </span>
                                {foraEntr && (
                                  <span title="Entrou fora do horário comercial">
                                    <Moon className="h-2.5 w-2.5 text-amber-500" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-2">
                              <span className="block max-w-[14rem] truncate"
                                title={[lead.modelo_interesse, lead.ambiente].filter(Boolean).join(' · ') || undefined}>
                                {lead.modelo_interesse ? <span className="font-medium">{lead.modelo_interesse}</span> : !lead.ambiente && <span className="text-muted-foreground">—</span>}
                                {lead.ambiente && <span className="text-muted-foreground">{lead.modelo_interesse ? ' · ' : ''}{lead.ambiente}</span>}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                              {valorTxt ?? <span className="font-normal text-muted-foreground">—</span>}
                            </td>
                            <td className="px-4 py-2 tabular-nums whitespace-nowrap text-muted-foreground"
                              title={lead.timestamp_ultima_msg
                                ? `${fmtDate(lead.timestamp_ultima_msg)} às ${fmtTime(lead.timestamp_ultima_msg)}${foraMsg ? ' · fora do horário comercial' : ''}${emEspera ? ' · esperando resposta' : ''}`
                                : undefined}>
                              <span className="inline-flex items-center gap-1">
                                {emEspera && <Clock className="h-3 w-3 shrink-0 text-amber-500" aria-hidden="true" />}
                                {fmtRelativo(lead.timestamp_ultima_msg)}
                              </span>
                            </td>
                            <td className="px-4 py-2">
                              <SeloStatus status={lead.status_lead} motivo={lead.status_motivo}
                                extra={leituraIA ? `Leitura da IA: ${leituraIA}` : undefined} />
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center justify-end gap-1">
                                {lead.whatsapp && (
                                  <a
                                    href={`https://wa.me/${formatWaNumber(lead.whatsapp)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={`WhatsApp ${lead.whatsapp}`}
                                    aria-label={`Abrir ${lead.whatsapp} no WhatsApp`}
                                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                                {!conv && (
                                  confirmId === lead.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          marcarConvertido(lead.id, {
                                            onError: () => toast('error', 'Erro ao marcar como convertido.'),
                                            onSuccess: () => {
                                              // já emenda o fechamento: form pré-preenchido salvando direto como fechado
                                              setOrcFechado(true)
                                              setLeadOrcamento(lead)
                                              toast('success', 'Convertido! Confira os dados e salve o orçamento fechado.')
                                            },
                                          })
                                          setConfirmId(null)
                                        }}
                                        disabled={marcando}
                                        className="rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors"
                                      >
                                        {marcando ? '…' : <><Check className="inline h-3 w-3 mr-1" />Confirmar</>}
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setConfirmId(null) }}
                                        className="rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted transition-colors"
                                      >
                                        Não
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); setConfirmId(lead.id) }}
                                      title="Marca este lead como convertido no CRM. Para registrar o faturamento, feche o orçamento correspondente na aba Planilha."
                                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      Converteu
                                    </button>
                                  )
                                )}
                                {chatwootUrl(lead) && (
                                  <a
                                    href={chatwootUrl(lead)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title="Abrir conversa no Chatwoot"
                                    aria-label="Abrir conversa no Chatwoot"
                                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                                <button
                                  onClick={(e) => { e.stopPropagation(); setExpandedId(expanded ? null : lead.id) }}
                                  aria-label={expanded ? 'Recolher detalhes' : 'Ver detalhes'}
                                  aria-expanded={expanded}
                                  className="rounded-md p-1 hover:bg-muted transition-colors"
                                >
                                  <ChevronRight className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${expanded ? 'rotate-90' : ''}`} />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {expanded && (
                            <tr key={`${lead.id}-exp`} className="border-b bg-muted/10">
                              <td colSpan={6} className="px-6 py-5">
                                <div className="mx-auto grid w-full max-w-5xl gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
                                <div className="min-w-0 space-y-4">
                                {lead.resumo_conversa && (
                                  <div>
                                    <RotuloPainel>Resumo da conversa</RotuloPainel>
                                    {/* prosa longa fica presa em ~70ch: a tabela é larga demais pra ler corrido */}
                                    <p className="max-w-[68ch] text-pretty text-sm leading-relaxed text-foreground/80">
                                      {lead.resumo_conversa}
                                    </p>
                                  </div>
                                )}
                                {lead.status_motivo && (
                                  <div>
                                    <RotuloPainel>Por que está neste estágio</RotuloPainel>
                                    <p className="max-w-[68ch] text-sm leading-relaxed text-foreground/80">{lead.status_motivo}</p>
                                  </div>
                                )}
                                {/* Orçamentos da IA vinculados a este lead */}
                                {(() => {
                                  const orcs = orcsDoLead(lead)
                                  if (orcs.length === 0) return null
                                  return (
                                    <div>
                                      <RotuloPainel>Orçamentos da IA deste lead ({orcs.length})</RotuloPainel>
                                      <div className="flex flex-wrap gap-2">
                                        {orcs.map(o => {
                                          const total = (o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0) + (o.valor_colocacao ?? 0)
                                          return (
                                            <span key={o.id}
                                              className="inline-flex items-center gap-2 rounded-lg border bg-background px-2.5 py-1.5 text-xs">
                                              <FileText className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                                              {o.modelo ? <span className="font-medium">{o.modelo}</span> : !o.ambiente && <span className="text-muted-foreground">—</span>}
                                              {o.largura && o.altura && (
                                                <span className="tabular-nums text-muted-foreground">{o.largura}×{o.altura}m</span>
                                              )}
                                              {/* valor sempre no mesmo lugar: sem ele as pastilhas ficavam desencontradas */}
                                              <span className={cn('ml-auto tabular-nums',
                                                total > 0 ? 'font-bold text-foreground' : 'text-muted-foreground/40')}>
                                                {total > 0 ? formatCurrency(total) : 'sem valor'}
                                              </span>
                                              <span className="tabular-nums text-muted-foreground/60">{fmtDate(o.created_at)}</span>
                                            </span>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  )
                                })()}

                                {/* Ações do lead */}
                                <div className="flex flex-wrap gap-2 pt-1">
                                  <Button size="sm"
                                    onClick={(e) => { e.stopPropagation(); setOrcFechado(false); setLeadOrcamento(lead) }}>
                                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Criar orçamento com estes dados
                                  </Button>
                                  {chatwootUrl(lead) && (
                                    <a
                                      href={chatwootUrl(lead)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                      Ver conversa no Chatwoot
                                    </a>
                                  )}
                                </div>
                                </div>

                                {/* Ficha do pedido: rótulo à esquerda, valor à direita */}
                                <dl className="h-fit divide-y divide-border/50 rounded-xl border bg-card px-4 py-1.5">
                                  <div className="flex items-center justify-between gap-4 py-1.5">
                                    <dt className="shrink-0 text-xs text-muted-foreground">Origem</dt>
                                    <dd className="w-32" onClick={e => e.stopPropagation()}>
                                      <CustomSelect
                                        value={acharOrigem(lead.origem).id === SEM_ORIGEM.id ? '' : acharOrigem(lead.origem).id}
                                        onChange={(v: string) => definirOrigem({ id: lead.id, origem: v || null })}
                                        options={[
                                          { value: '', label: 'Sem origem' },
                                          ...ORIGENS.map(o => ({ value: o.id, label: o.rotulo })),
                                        ]}
                                        className={cn('w-full py-1 text-xs', salvandoOrigem && 'opacity-60')}
                                      />
                                    </dd>
                                  </div>
                                  <CampoLead rotulo="Campanha" valor={lead.origem_campanha} />
                                  <CampoLead rotulo="Medidas" valor={lead.medidas_coletadas} />
                                  <CampoLead rotulo="Tecido / Cor" valor={lead.tecido_cor} />
                                  <CampoLead rotulo="Acabamento" valor={lead.acabamento_desejado} />
                                  <CampoLead rotulo="Quantidade" valor={lead.quantidade} />
                                  <CampoLead rotulo="Instalação" valor={lead.precisa_instalacao} />
                                  <CampoLead rotulo="Data medição" valor={lead.data_medicao_instalacao} destaque />
                                  <CampoLead rotulo="Cidade" valor={lead.cidade} />
                                  <CampoLead rotulo="CEP" valor={lead.endereco_cep} />
                                  <CampoLead rotulo="Tipo de imóvel" valor={lead.tipo_imovel} />
                                  <CampoLead rotulo="Último valor cotado" valor={lead.ultimo_valor_cotado} destaque />
                                </dl>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile */}
              <div className="md:hidden divide-y">
                {paginatedLeads.map((lead) => {
                  const conv     = isConvertido(lead.status_lead, convertidosPorTelefone.has(lead.id))
                  const expanded = expandedId === lead.id
                  const emEspera = !conv && horasDecorridas(lead.timestamp_ultima_msg) > ESPERA_HORAS
                  return (
                    <div key={lead.id} className={cn(conv && 'opacity-60')}>
                      <div className="px-4 py-4">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div>
                            <p className="font-semibold text-sm">{lead.nome ?? 'Sem nome'}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <SeloOrigem origem={lead.origem} campanha={lead.origem_campanha} neutro />
                              <SeloClassificacao lead={lead} neutro />
                              {estaComEquipe(lead) && <SeloComEquipe />}
                            </div>
                            {lead.whatsapp && (
                              <span className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs text-muted-foreground">{lead.whatsapp}</span>
                                <a
                                  href={`https://wa.me/${formatWaNumber(lead.whatsapp)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Abrir no WhatsApp"
                                  className="flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                                >
                                  <MessageCircle className="h-3 w-3 shrink-0" />
                                  WA
                                </a>
                              </span>
                            )}
                          </div>
                          <SeloStatus status={lead.status_lead} motivo={lead.status_motivo} className="shrink-0" />
                        </div>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            {emEspera && <Clock className="h-3 w-3 text-amber-500 shrink-0" />}
                            {fmtDate(lead.created_at)} {fmtTime(lead.created_at)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {lead.ultimo_valor_cotado && !isNaN(parseFloat(lead.ultimo_valor_cotado)) && (
                              <span className="text-sm font-bold tabular-nums">{formatCurrency(parseFloat(lead.ultimo_valor_cotado))}</span>
                            )}
                            {!conv && (
                              mobileConfirmId === lead.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      marcarConvertido(lead.id, {
                                        onError: () => toast('error', 'Erro ao marcar como convertido.'),
                                        onSuccess: () => {
                                          setOrcFechado(true)
                                          setLeadOrcamento(lead)
                                          toast('success', 'Convertido! Confira os dados e salve o orçamento fechado.')
                                        },
                                      })
                                      setMobileConfirmId(null)
                                    }}
                                    disabled={marcando}
                                    className="rounded-lg bg-primary px-2 py-0.5 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-60 transition-colors"
                                  >
                                    {marcando ? '…' : <><Check className="inline h-3 w-3 mr-0.5" />Confirmar</>}
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setMobileConfirmId(null) }}
                                    className="rounded-lg border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setMobileConfirmId(lead.id) }}
                                  title="Marca este lead como convertido no CRM. Para registrar o faturamento, feche o orçamento correspondente na aba Planilha."
                                  className="rounded-lg border px-2 py-0.5 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
                                >
                                  <CheckCircle2 className="inline h-3 w-3 mr-0.5" />Converteu
                                </button>
                              )
                            )}
                            <button
                              onClick={(e) => { e.stopPropagation(); setExpandedId(expanded ? null : lead.id) }}
                              aria-label={expanded ? 'Recolher detalhes' : 'Expandir detalhes'}
                              title={expanded ? 'Recolher' : 'Expandir'}
                            >
                              <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? 'rotate-90' : ''}`} />
                            </button>
                          </div>
                        </div>
                      </div>
                      {expanded && (
                        <div className="px-4 pb-4 border-t bg-muted/10 space-y-2">
                          {lead.resumo_conversa && <div className="pt-3"><p className="text-xs text-muted-foreground mb-1">Resumo</p><p className="text-sm text-muted-foreground">{lead.resumo_conversa}</p></div>}
                          <div className="grid grid-cols-2 gap-3 pt-2 text-sm">
                            {lead.modelo_interesse        && <div><p className="text-xs text-muted-foreground">Modelo</p><p className="font-medium">{lead.modelo_interesse}</p></div>}
                            {lead.tecido_cor              && <div><p className="text-xs text-muted-foreground">Tecido/Cor</p><p className="font-medium">{lead.tecido_cor}</p></div>}
                            {lead.medidas_coletadas       && <div><p className="text-xs text-muted-foreground">Medidas</p><p className="font-medium">{lead.medidas_coletadas}</p></div>}
                            {lead.data_medicao_instalacao && <div><p className="text-xs text-muted-foreground">Data medição</p><p className="font-medium text-primary">{lead.data_medicao_instalacao}</p></div>}
                          </div>
                          <div className="flex flex-wrap gap-2 pt-3">
                            <button
                              onClick={(e) => { e.stopPropagation(); setOrcFechado(false); setLeadOrcamento(lead) }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90 transition-colors active:scale-95"
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              Criar orçamento
                            </button>
                            {chatwootUrl(lead) && (
                              <a
                                href={chatwootUrl(lead)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Conversa
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {leadsCollapsed && sortedLeads.length > PREVIA_LISTA && (
                <VerTodos total={sortedLeads.length} rotulo={sortedLeads.length === 1 ? 'lead' : 'leads'}
                  onClick={() => { setLeadsCollapsed(false); setLeadsPage(1) }} />
              )}

              {/* Footer centralizado */}
              {!leadsCollapsed && (foraLeads.length > 0 || foraMsgs.length > 0) && (
                <div className="border-t px-5 py-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  {foraLeads.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      <Moon className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span><span className="font-semibold text-foreground">{foraLeads.length}</span> pessoa{foraLeads.length !== 1 ? 's' : ''} entraram fora do horário comercial</span>
                    </span>
                  )}
                  {foraMsgs.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span><span className="font-semibold text-foreground">{foraMsgs.length}</span> última{foraMsgs.length !== 1 ? 's' : ''} mensagem{foraMsgs.length !== 1 ? 's' : ''} fora do horário</span>
                    </span>
                  )}
                </div>
              )}

              {/* Leads pagination */}
              {!leadsCollapsed && totalLeadPages > 1 && (
                <div className="flex items-center justify-between border-t px-5 py-3">
                  <span className="text-xs text-muted-foreground">
                    {(leadsPage - 1) * LEADS_PAGE_SIZE + 1}–{Math.min(leadsPage * LEADS_PAGE_SIZE, sortedLeads.length)} de {sortedLeads.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setLeadsPage(p => p - 1)} disabled={leadsPage === 1} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 text-xs font-medium tabular-nums">{leadsPage} / {totalLeadPages}</span>
                    <button onClick={() => setLeadsPage(p => p + 1)} disabled={leadsPage === totalLeadPages} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          </>
        )}
      </div>

      {/* ── Tabela de Orçamentos IA ── */}
      {errorOrc && (
        <AvisoErro mensagem="Não consegui ler os orçamentos da IA agora." aoTentar={() => void refetchOrc()} />
      )}
      <div className="rounded-xl border bg-card shadow-sm">
        <CabecalhoLista
          icone={FileText}
          titulo="Orçamentos da IA"
          total={orcFiltrados.length}
          aberto={!orcsCollapsed}
          onAlternar={() => { setOrcsCollapsed(v => !v); setOrcsPage(1) }}
        />

        {(
          orcFiltrados.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted/60">
                <Bot className="h-6 w-6 text-muted-foreground/50" />
              </div>
              <p className="text-sm font-medium">Nenhum orçamento neste período</p>
              <p className="text-sm text-muted-foreground">{orcamentosIA.length > 0 ? 'Tente outro período ou canal.' : 'Quando a Amanda passar um orçamento no WhatsApp, ele aparece aqui.'}</p>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className={tabela.theadRow}>
                      <OrcTh label="Data" k="created_at" />
                      <th className={cn(tabela.th, 'text-left')}>Cliente</th>
                      <OrcTh label="Produto" k="modelo" />
                      <th className={cn(tabela.th, 'text-left')}>Medidas</th>
                      <th className={cn(tabela.th, 'text-left')}>Tecido</th>
                      <OrcTh label="Total" k="valor" align="right" />
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedOrcs.map((o, rowIdx) => {
                      const total = (o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0) + (o.valor_colocacao ?? 0)
                      const dono = leadPorOrc.get(o.id)
                      const origemDono = dono ? acharOrigem(dono.origem) : null
                      const IconeOrigem = origemDono?.icone
                      // custo e margem são de admin no dash inteiro — aqui não podia ser diferente
                      const custo = o.custo_total_base != null || o.custo_acabamento_total != null
                        ? (o.custo_total_base ?? 0) + (o.custo_acabamento_total ?? 0) : null
                      const detalheTotal = [
                        ehAdmin && custo != null ? `Custo ${formatCurrency(custo)}` : null,
                        o.valor_venda_total_base != null
                          ? `Produto ${formatCurrency((o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0))}` : null,
                        o.valor_colocacao != null ? `Colocação ${formatCurrency(o.valor_colocacao)}` : null,
                      ].filter(Boolean).join(' · ')
                      return (
                        <tr key={o.id} className={cn('border-b last:border-0 transition-colors hover:bg-muted/30', rowIdx % 2 === 1 && 'bg-muted/[0.15]')}>
                          <td className="px-4 py-2.5 text-muted-foreground tabular-nums whitespace-nowrap"
                            title={`${fmtDate(o.created_at)} às ${fmtTime(o.created_at)}`}>
                            {fmtDiaMes(o.created_at)}
                          </td>
                          <td className="px-4 py-2.5">
                            {dono ? (
                              <span className="flex max-w-[13rem] items-center gap-1.5">
                                {IconeOrigem && (
                                  <span title={dono.origem_campanha ? `${origemDono!.rotulo} · ${dono.origem_campanha}` : origemDono!.rotulo}
                                    className="shrink-0 text-muted-foreground">
                                    <IconeOrigem className="h-3 w-3" aria-hidden="true" />
                                  </span>
                                )}
                                <span className="truncate font-medium" title={dono.nome ?? undefined}>{nomeLegivel(dono.nome)}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground/60">sem lead vinculado</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="block max-w-[14rem] truncate" title={[o.modelo, o.ambiente].filter(Boolean).join(' · ') || undefined}>
                              <span className="font-medium">{o.modelo ?? '—'}</span>
                              {o.ambiente && <span className="text-muted-foreground">{o.modelo ? ' · ' : ''}{o.ambiente}</span>}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 tabular-nums whitespace-nowrap">
                            {o.largura && o.altura ? `${o.largura}×${o.altura}m` : <span className="text-muted-foreground">—</span>}
                            {o.quantidade && o.quantidade > 1 ? <span className="text-muted-foreground"> ×{o.quantidade}</span> : null}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="block max-w-[14rem] truncate" title={[o.tecido, o.acabamento].filter(Boolean).join(' · ') || undefined}>
                              {o.tecido ?? <span className="text-muted-foreground">—</span>}
                              {o.acabamento && <span className="text-muted-foreground"> · {o.acabamento}</span>}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap" title={detalheTotal || undefined}>
                            {total > 0
                              ? <span className="font-bold">{formatCurrency(total)}</span>
                              : <span className="text-muted-foreground">—</span>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y">
                {paginatedOrcs.map((o) => {
                  const total = (o.valor_venda_total_base ?? 0) + (o.valor_venda_acabamento_total ?? 0) + (o.valor_colocacao ?? 0)
                  return (
                    <div key={o.id} className="px-4 py-4">
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {leadPorOrc.get(o.id)?.nome ?? o.modelo ?? '—'}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {[o.modelo, o.ambiente].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </div>
                        {total > 0 && <span className="shrink-0 text-sm font-bold tabular-nums">{formatCurrency(total)}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {o.largura && o.altura ? `${o.largura}×${o.altura}m · ` : ''}{o.tecido ?? ''}
                        {o.quantidade ? ` · ${o.quantidade}un` : ''} · {fmtDate(o.created_at)}
                      </p>
                    </div>
                  )
                })}
              </div>

              {orcsCollapsed && sortedOrcs.length > PREVIA_LISTA && (
                <VerTodos total={sortedOrcs.length} rotulo={sortedOrcs.length === 1 ? 'orçamento' : 'orçamentos'}
                  onClick={() => { setOrcsCollapsed(false); setOrcsPage(1) }} />
              )}

              {/* Footer centralizado */}
              {!orcsCollapsed && <div className="border-t px-5 py-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                <span>Total cotado: <span className="font-semibold text-foreground">{formatCurrency(valorTotal)}</span></span>
                {orcFiltrados.length > 0 && (
                  <span>Ticket médio: <span className="font-semibold text-foreground">
                    {formatCurrency(valorTotal / orcFiltrados.length)}
                  </span></span>
                )}
                {orcFiltrados.some((o) => o.valor_colocacao) && (
                  <span>Colocação: <span className="font-semibold text-foreground">{formatCurrency(orcFiltrados.reduce((s, o) => s + (o.valor_colocacao ?? 0), 0))}</span></span>
                )}
              </div>}

              {/* Orcs pagination */}
              {!orcsCollapsed && totalOrcPages > 1 && (
                <div className="flex items-center justify-between border-t px-5 py-3">
                  <span className="text-xs text-muted-foreground">
                    {(orcsPage - 1) * ORCS_PAGE_SIZE + 1}–{Math.min(orcsPage * ORCS_PAGE_SIZE, sortedOrcs.length)} de {sortedOrcs.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setOrcsPage(p => p - 1)} disabled={orcsPage === 1} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 text-xs font-medium tabular-nums">{orcsPage} / {totalOrcPages}</span>
                    <button onClick={() => setOrcsPage(p => p + 1)} disabled={orcsPage === totalOrcPages} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )
        )}
      </div>
      {/* Lead → orçamento em 1 clique (fechado=true quando vem do botão Converteu) */}
      <NovoOrcamentoForm
        open={!!leadOrcamento}
        onClose={() => { setLeadOrcamento(null); setOrcFechado(false) }}
        toast={toast}
        initial={initialOrcamento}
        fonte="agente-ia"
        fechado={orcFechado}
      />

      <Toaster toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}
