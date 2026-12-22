import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart2, Bot, Calculator, CircleDollarSign, Wallet, Package, ShieldCheck, CheckCircle2, Command, MessagesSquare } from 'lucide-react'
import { useProfile } from '@/hooks/useProfile'
import { useOrcamentos } from '@/hooks/useOrcamentos'
import { useCrmLeads } from '@/hooks/useAgenteIA'
import { usePresence } from '@/hooks/usePresence'
import { useCommandPalette } from '@/hooks/useCommandPalette'
import CommandPalette from '@/components/shared/CommandPalette'
import AvatarInitials from '@/components/shared/AvatarInitials'
import AvisoErro from '@/components/shared/AvisoErro'
import BotaoCobrar from '@/components/pedidos/BotaoCobrar'
import { formatCurrency, cn } from '@/lib/utils'
import { comTransicao } from '@/lib/viewTransition'
import { ADMIN_EMAIL, ESTOQUE_EMAIL } from '@/lib/constants'
import { linkWhatsApp } from '@/lib/acompanhar'
import { resumoInicio, type Entrega } from '@/lib/inicio'
import type { Pedido } from '@/lib/pedidos'

/**
 * As áreas do dia a dia são cartões; Agente IA e Relatórios, que se abre de vez em quando, são
 * faixas baixas no fim. Cada pessoa vê as áreas que pode, então a largura sai da quantidade:
 * toda linha fecha as 6 colunas e nenhum cartão sobra sozinho.
 */
const VAOS_DIA: Record<number, string[]> = {
  1: ['sm:col-span-6'],
  2: ['sm:col-span-3', 'sm:col-span-3'],
  3: ['sm:col-span-2', 'sm:col-span-2', 'sm:col-span-2'],
  4: ['sm:col-span-3', 'sm:col-span-3', 'sm:col-span-3', 'sm:col-span-3'],
  5: ['sm:col-span-3', 'sm:col-span-3', 'sm:col-span-2', 'sm:col-span-2', 'sm:col-span-2'],
}
const GRADE = 'grid w-full max-w-5xl grid-cols-1 gap-3 sm:grid-cols-6 sm:gap-4'

type Badge = { label: string; tone: 'primary' | 'amber' }

function AreaCard({ titulo, descricao, icon: Icon, onClick, badge, animIcone, delay = 0, viajando, vao, principal, faixa }: {
  titulo: string; descricao: string; icon: typeof Calculator; onClick: () => void
  badge?: Badge; animIcone?: string; delay?: number
  /** true enquanto este ícone é o shared element da transição de saída */
  viajando?: boolean
  /** classe de largura na grade */
  vao: string
  /** o cartão escuro, com a persiana */
  principal?: boolean
  /** faixa baixa: áreas de consulta */
  faixa?: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const rafRef = useRef(0)

  function onMove(e: React.MouseEvent) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (rafRef.current) return
    const el = ref.current
    if (!el) return
    const { clientX, clientY } = e
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const r = el.getBoundingClientRect()
      const px = (clientX - r.left) / r.width
      const py = (clientY - r.top) / r.height
      el.style.setProperty('--tilt-y', `${(px - 0.5) * 4}deg`)
      el.style.setProperty('--tilt-x', `${(0.5 - py) * 4}deg`)
      el.style.setProperty('--glow-x', `${px * 100}%`)
      el.style.setProperty('--glow-y', `${py * 100}%`)
    })
  }
  function onLeave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--tilt-x', '0deg')
    el.style.setProperty('--tilt-y', '0deg')
  }

  return (
    <button ref={ref} onClick={onClick} onMouseMove={faixa ? undefined : onMove} onMouseLeave={faixa ? undefined : onLeave}
      className={cn(
        'group superficie area-card home-enter relative flex items-center gap-4 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        faixa ? 'area-faixa sm:gap-3 sm:px-4 sm:py-3.5' : 'tilt-card sm:flex-col sm:gap-0 sm:p-6 sm:text-center',
        principal && 'area-principal', vao,
      )}
      style={{ '--enter-delay': `${delay}ms` } as React.CSSProperties}>
      {/* só o cartão principal tem persiana, e só na beirada: a luz atrás, as lâminas abrem no hover */}
      {principal && <>
        <span className="area-luz" aria-hidden="true" />
        <span className="area-laminas" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <i key={i} style={{ '--n': i } as React.CSSProperties} />)}
        </span>
      </>}

      <span className={cn('flex shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
        faixa ? 'h-11 w-11 sm:h-10 sm:w-10' : 'h-11 w-11 sm:h-16 sm:w-16 sm:rounded-2xl',
        principal ? 'bg-white/10 text-[hsl(30_95%_68%)] ring-1 ring-white/15' : 'bg-primary/10 text-primary')}
        style={viajando ? ({ viewTransitionName: 'icone-area' } as React.CSSProperties) : undefined}>
        <Icon className={cn('h-6 w-6', faixa ? 'sm:h-5 sm:w-5' : 'sm:h-8 sm:w-8', animIcone)} aria-hidden="true" />
      </span>
      <span className={cn('min-w-0 flex-1', !faixa && 'sm:mt-4 sm:flex-none')}>
        <h2 className={cn('font-display font-bold tracking-tight', faixa ? 'text-base' : 'text-lg sm:text-2xl', !principal && 'text-foreground')}>{titulo}</h2>
        <span className={cn('mt-0.5 block text-[13px] leading-snug [text-wrap:pretty]',
          !faixa && 'sm:mx-auto sm:mt-2 sm:max-w-[19rem] sm:text-sm sm:leading-relaxed',
          principal ? 'text-white/80' : 'text-foreground/65')}>{descricao}</span>
      </span>
      {badge && (
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none tabular-nums', !faixa && 'sm:absolute sm:right-4 sm:top-4',
          principal ? 'bg-[hsl(24_9%_14%)] text-white ring-1 ring-white/20'
            : badge.tone === 'amber' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-muted text-foreground/80')}>
          {badge.label}
        </span>
      )}
      {/* parece botão, mas quem recebe o clique é o cartão inteiro: acende junto com ele */}
      <span className={cn('flex shrink-0', !faixa && 'sm:mt-auto sm:pt-5')}>
        <span className={cn('area-acao', faixa && 'area-acao-icone', principal && 'area-acao-cheia')}>
          <span className={faixa ? 'sr-only' : 'max-sm:sr-only'}>Acessar</span>
          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </span>
    </button>
  )
}

function CardSkeleton({ vao }: { vao: string }) {
  return (
    <div className={cn('superficie flex items-center gap-4 p-4 sm:flex-col sm:gap-0 sm:p-6', vao)} aria-hidden>
      <div className="h-11 w-11 shrink-0 rounded-xl skeleton-shimmer sm:h-16 sm:w-16" />
      <div className="h-6 w-32 rounded-lg skeleton-shimmer sm:mt-5" />
      <div className="h-3 w-44 max-w-full rounded skeleton-shimmer max-sm:hidden sm:mt-3" />
      <div className="h-10 w-32 rounded-lg skeleton-shimmer max-sm:hidden sm:mt-9" />
    </div>
  )
}

function saudacao(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Boa madrugada'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

function primeiroNome(profile: { full_name?: string | null; email?: string | null } | null | undefined): string {
  const raw = profile?.full_name?.trim() || profile?.email?.split('@')[0] || ''
  const nome = raw.split(/\s+/)[0]
  return nome ? nome.charAt(0).toUpperCase() + nome.slice(1) : ''
}

/* ── Avisos do fim da tela: para ver de passagem. Sem trilho, sem sombra e em letra
   menor, porque o foco daqui são os cartões das áreas. ── */

const PAINEL_CLS = 'min-w-0 overflow-hidden rounded-xl border border-border/60 bg-card/70'
const MAX_LINHAS = 4

function CabecalhoPainel({ titulo, apoio, acao }: {
  titulo: string; apoio?: string; acao: { label: string; titulo?: string; onClick: () => void }
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/50 py-1.5 pl-4 pr-2">
      <div className="min-w-0 sm:flex sm:items-baseline sm:gap-2">
        <h2 className="shrink-0 text-[13px] font-semibold text-foreground/80">{titulo}</h2>
        {apoio && <p className="min-w-0 text-xs text-muted-foreground sm:truncate">{apoio}</p>}
      </div>
      <button type="button" onClick={acao.onClick} title={acao.titulo}
        className="group inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
        {acao.label}
        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
      </button>
    </div>
  )
}

const oQueE = (p: Pedido) => {
  const modelos = [...new Set(p.itens.map(o => o.modelo).filter(Boolean))].join(' + ') || '—'
  return p.itens.length > 1 ? `${modelos} · ${p.itens.length} itens` : modelos
}
const haDias = (d: number) => (d === 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`)
const emDias = (d: number) => (d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`)

const LINHA_BTN = 'flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60'

/** Pedido parado: a régua embaixo do valor compara com o maior da lista, então a ordem se lê de longe. */
function LinhaPedido({ pedido: p, maior, comWhatsApp, onClick }: { pedido: Pedido; maior: number; comWhatsApp: boolean; onClick: () => void }) {
  return (
    <li className="flex h-12 items-center gap-3 pr-4 transition-colors hover:bg-muted/40">
      <button type="button" onClick={onClick} className={cn(LINHA_BTN, 'self-stretch pl-4')}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium leading-tight text-foreground">{p.cliente || 'Sem nome'}</span>
          {/* falta espaço no celular: quem trunca é o modelo, nunca o tempo */}
          <span className="flex text-xs text-muted-foreground">
            <span className="truncate">{oQueE(p)}</span>
            <span className="shrink-0 whitespace-pre"> · </span>
            <span className={cn('shrink-0 tabular-nums', p.dias >= 3 && 'font-medium text-amber-700 dark:text-amber-400')}>{haDias(p.dias)}</span>
          </span>
        </span>
        <span className="w-24 shrink-0 text-right sm:w-32">
          <span className="block text-[13px] font-semibold leading-tight tabular-nums text-foreground/85">{formatCurrency(p.total)}</span>
          <span className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className="ml-auto block h-full rounded-full bg-foreground/30" style={{ width: `${maior > 0 ? Math.max(4, (p.total / maior) * 100) : 0}%` }} />
          </span>
        </span>
      </button>
      {/* coluna fixa: se uma linha da lista tem WhatsApp, todas reservam o lugar e o valor não sai do alinhamento */}
      {comWhatsApp && (
        <span className="flex w-9 shrink-0 sm:w-24">
          <BotaoCobrar pedido={p} className="w-full border-transparent px-2 font-medium max-sm:h-9 max-sm:gap-0 max-sm:px-0 max-sm:text-[0px]" />
        </span>
      )}
    </li>
  )
}

/** Entrega: a data vem primeiro, porque é por ela que se procura. */
function LinhaEntrega({ entrega: { pedido: p, dia, emDias: d }, onClick }: { entrega: Entrega; onClick: () => void }) {
  const [ano, mes, num] = dia.split('-').map(Number)
  return (
    <li className="h-12 transition-colors hover:bg-muted/40">
      <button type="button" onClick={onClick} className={cn(LINHA_BTN, 'h-full w-full px-4')}>
        <span className="w-12 shrink-0 text-xs font-semibold tabular-nums text-foreground/75">
          {num} {new Date(ano, mes - 1, num).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium leading-tight text-foreground">{p.cliente || 'Sem nome'}</span>
          <span className="block truncate text-xs text-muted-foreground">{oQueE(p)}</span>
        </span>
        <span className={cn('shrink-0 text-xs tabular-nums', d <= 1 ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
          {emDias(d)}
        </span>
      </button>
    </li>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const { data: profile, isLoading } = useProfile()
  const { data: orcamentos = [], isLoading: carregandoOrc, isError: erroOrc, refetch } = useOrcamentos()
  const { data: leads = [] } = useCrmLeads()
  const others = usePresence(profile ?? null, 'inicio')
  const { open: paletteOpen, close: closePalette } = useCommandPalette()

  // Coreografia completa só na 1ª visita da sessão; depois, fade rápido (a Home não pode "fazer esperar")
  const [coreo] = useState<'home-choreo' | 'home-quick'>(() => {
    try {
      if (sessionStorage.getItem('sombrear-home-coreo')) return 'home-quick'
      sessionStorage.setItem('sombrear-home-coreo', '1')
      return 'home-choreo'
    } catch { return 'home-choreo' }
  })
  const ir = (path: string) => comTransicao(() => navigate(path))

  // Ícone que viaja: na IDA marca o card clicado antes da transição e avisa o destino;
  // na VOLTA (← Início) o Dashboard deixa o aviso e o card correspondente "recebe" o voo.
  const [viajante, setViajante] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem('sombrear-vt-icone')
      sessionStorage.removeItem('sombrear-vt-icone')
      return v
    } catch { return null }
  })
  useEffect(() => {
    if (!viajante) return
    const t = setTimeout(() => setViajante(null), 600)
    return () => clearTimeout(t)
  }, [viajante])
  function irArea(area: string, path: string) {
    try { sessionStorage.setItem('sombrear-vt-icone', area) } catch { /* segue sem voo */ }
    flushSync(() => setViajante(area))
    comTransicao(() => navigate(path))
  }

  // Parallax sutil das orbes de fundo (desativado com prefers-reduced-motion)
  const fundoRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    function onMove(e: MouseEvent) {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const x = (e.clientX / window.innerWidth - 0.5) * 24
        const y = (e.clientY / window.innerHeight - 0.5) * 16
        fundoRef.current?.style.setProperty('--par-x', `${x}px`)
        fundoRef.current?.style.setProperty('--par-y', `${y}px`)
      })
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => { window.removeEventListener('mousemove', onMove); if (raf) cancelAnimationFrame(raf) }
  }, [])

  useEffect(() => { document.title = 'Sombrear - Início' }, [])

  const isAdmin      = profile?.email === ADMIN_EMAIL || profile?.is_admin === true
  const canOrcamento = isAdmin || profile?.pode_orcamento === true
  const canEstoque   = isAdmin || profile?.pode_estoque === true || profile?.email === ESTOQUE_EMAIL
  const canAgenteIA  = isAdmin || profile?.pode_agente_ia === true
  const canPrecos    = isAdmin || profile?.pode_precos === true
  const canFechamento = isAdmin || profile?.pode_fechamento === true
  const canConversas = isAdmin || profile?.pode_conversas === true

  const noAccess = !isLoading && profile && !canOrcamento && !canEstoque && !canAgenteIA && !canPrecos && !canFechamento && !canConversas && !isAdmin

  const resumo = useMemo(() => resumoInicio(orcamentos), [orcamentos])
  const leadsAguardando = useMemo(() => leads.filter(l => {
    const v = l.status_lead?.toLowerCase().trim() ?? ''
    return v === 'aguardando_atendimento' || v === 'aguardando_atendente' || v === 'transferido'
  }).length, [leads])

  // o que se mexe todo dia, na ordem de uso
  const doDia = [
    canOrcamento && { id: 'orcamento', path: '/orcamentos/calcular-orcamento', titulo: 'Orçamento', icon: Calculator, animIcone: 'icon-press',
      descricao: 'Calcular preços, gerar propostas, gerenciar planilhas de orçamento e custos.',
      badge: resumo.feitosHoje > 0 ? { label: `${resumo.feitosHoje} hoje`, tone: 'primary' as const } : undefined },
    canConversas && { id: 'conversas', path: '/conversas', titulo: 'Conversas', icon: MessagesSquare, animIcone: 'icon-peek',
      descricao: 'Atender o WhatsApp da loja: responder clientes, pausar a IA e encerrar conversas.' },
    canFechamento && { id: 'fechamento', path: '/fechamento', titulo: 'Semanário', icon: Wallet, animIcone: 'icon-coin',
      descricao: 'Vendas efetivadas, quanto vai para a parceira e o que sobra para a loja.' },
    canPrecos && { id: 'precos', path: '/precos', titulo: 'Tabela de Preços', icon: CircleDollarSign, animIcone: 'icon-coin',
      descricao: 'Preços, promoções, simulador e o assistente: a fonte central dos orçamentos.' },
    canEstoque && { id: 'estoque', path: '/estoque', titulo: 'Estoque', icon: Package, animIcone: 'icon-sway',
      descricao: 'Gerenciar produtos, fornecedores, registrar entradas, vendas e analisar performance.' },
  ].filter(a => !!a)
  const deConsulta = [
    canAgenteIA && { id: 'agente-ia', path: '/agente-ia', titulo: 'Agente IA', icon: Bot, animIcone: 'icon-peek',
      descricao: 'Leads do WhatsApp e orçamentos da IA.',
      badge: leadsAguardando > 0 ? { label: `${leadsAguardando} aguardando`, tone: 'amber' as const } : undefined },
    (canOrcamento || canFechamento) && { id: 'relatorios', path: '/relatorios', titulo: 'Relatórios', icon: BarChart2, animIcone: 'icon-press',
      descricao: 'Funil por canal, análises e os resumos escritos pela IA.' },
  ].filter(a => !!a)

  const entregas = canFechamento ? resumo.entregas : []
  const abrirPedido = (p: Pedido) => ir(`/orcamentos/planilha?filtro=sem-resposta&pedido=${encodeURIComponent(p.chave)}`)

  const nome = primeiroNome(profile)
  const dataLonga = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className={cn('relative isolate min-h-dvh flex flex-col items-center justify-center bg-background px-4 pt-16 pb-10 md:pt-12 overflow-hidden', coreo)}>
      {/* Sol pela persiana: brilho da marca, lâminas de luz e orbes em três profundidades.
          `fixed` = do tamanho da janela, não da página; e o `isolate` da raiz é o que deixa
          isto aparecer (sem ele o bg-background cobria o fundo inteiro). */}
      <div ref={fundoRef} className="ceu fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden>
        <div className="ceu-plano" style={{ '--prof': 0.5 } as React.CSSProperties}><div className="ceu-orbe ceu-ambar" /></div>
        <div className="ceu-plano" style={{ '--prof': 0.9 } as React.CSSProperties}><div className="ceu-laminas" /></div>
        <div className="ceu-plano" style={{ '--prof': 1.4 } as React.CSSProperties}><div className="ceu-orbe ceu-sol" /></div>
        <div className="ceu-plano" style={{ '--prof': 2 } as React.CSSProperties}><div className="ceu-orbe ceu-brasa" /></div>
        <div className="dot-grid absolute inset-0" />
      </div>

      {/* Perfil: a foto/nome leva à conta (Usuários); não há card para isso */}
      {profile && (
        <button type="button" onClick={() => navigate('/usuarios/minha-conta')}
          title="Minha conta" aria-label="Minha conta"
          className="home-enter absolute z-10 top-4 right-4 md:top-6 md:right-8 inline-flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          style={{ '--enter-delay': '60ms' } as React.CSSProperties}>
          <span className="relative">
            <AvatarInitials name={profile.full_name || profile.email} size="sm" />
            {isAdmin && (
              <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary ring-1 ring-background">
                <ShieldCheck className="h-2 w-2 text-white" />
              </span>
            )}
          </span>
          <span className="max-w-[10rem] truncate text-sm font-medium text-foreground">{nome || 'Minha conta'}</span>
        </button>
      )}

      {/* Logo + saudação */}
      <div className="text-center mb-7 md:mb-8">
        <div className="home-logo inline-flex h-16 w-16 md:h-20 md:w-20 rounded-2xl md:rounded-3xl bg-brand-gradient items-center justify-center mb-4 md:mb-5 shadow-brand">
          <span className="text-white text-3xl md:text-4xl font-bold font-display tracking-tight">S</span>
        </div>
        <h1 className="home-enter font-display text-3xl md:text-5xl font-bold text-foreground tracking-tight [text-wrap:balance]"
          style={{ '--enter-delay': '70ms' } as React.CSSProperties}>
          {nome ? `${saudacao()}, ${nome}` : 'Sombrear'}
        </h1>
        <p className="home-enter text-sm md:text-base text-foreground/75 mt-2 first-letter:uppercase"
          style={{ '--enter-delay': '120ms' } as React.CSSProperties}>{dataLonga}</p>

        {/* Presença: quem mais está no sistema agora */}
        {others.length > 0 && (
          <div className="home-enter mt-3 inline-flex items-center gap-2 rounded-full bg-card border border-border px-3 py-1.5 shadow-sm"
            style={{ '--enter-delay': '170ms' } as React.CSSProperties}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <div className="flex -space-x-1.5">
              {others.slice(0, 3).map(u => <AvatarInitials key={u.id} name={u.name} size="xs" />)}
            </div>
            <span className="text-xs text-muted-foreground">
              {others.length === 1 ? `${others[0].name.split(' ')[0]} está online` : `${others.length} pessoas online`}
            </span>
          </div>
        )}
      </div>

      {noAccess ? (
        <div className="superficie max-w-md w-full p-12 text-center">
          <ShieldCheck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-bold text-foreground mb-2">Acesso pendente</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Sua conta ainda não possui permissões configuradas. Fale com o administrador do sistema.
          </p>
        </div>
      ) : isLoading ? (
        <div className={GRADE}>{VAOS_DIA[5].map((v, i) => <CardSkeleton key={i} vao={v} />)}</div>
      ) : (
        // Usuários não tem cartão: entra-se pela foto/nome no topo
        <div className={GRADE}>
          {doDia.map(({ id, path, ...a }, i) => (
            <AreaCard key={id} {...a} vao={VAOS_DIA[doDia.length][i]} principal={i === 0} delay={260 + i * 45}
              viajando={viajante === id} onClick={() => irArea(id, path)} />
          ))}
          {deConsulta.map(({ id, path, ...a }, i) => (
            <AreaCard key={id} {...a} faixa vao={deConsulta.length === 1 ? 'sm:col-span-6' : 'sm:col-span-3'} delay={260 + (doDia.length + i) * 45}
              viajando={viajante === id} onClick={() => irArea(id, path)} />
          ))}
        </div>
      )}

      {/* Vale ver de passagem; o foco da tela são os cartões acima */}
      {!isLoading && !noAccess && (canOrcamento || entregas.length > 0) && (
        <div className={cn('home-enter mt-12 grid w-full max-w-5xl items-stretch gap-3 sm:gap-4 md:mt-16',
          canOrcamento && entregas.length > 0 && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}
          style={{ '--enter-delay': '560ms' } as React.CSSProperties}>
          {canOrcamento && (erroOrc ? (
            <AvisoErro mensagem="Não consegui carregar os orçamentos." aoTentar={() => refetch()} className="bg-card" />
          ) : (
            <section className={PAINEL_CLS}>
              <CabecalhoPainel titulo="Para resolver"
                apoio={resumo.esperando.length > MAX_LINHAS
                  ? `As ${MAX_LINHAS} maiores das ${resumo.esperando.length} propostas sem resposta em 7 dias`
                  : 'Propostas sem resposta nos últimos 7 dias, maiores primeiro'}
                acao={{ label: 'Ver todas', titulo: `Abrir as ${resumo.semRespostaTotal} sem resposta, de qualquer data`,
                  onClick: () => ir('/orcamentos/planilha?filtro=sem-resposta') }} />
              {carregandoOrc ? (
                <div className="divide-y divide-border/60" aria-busy="true">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="flex h-12 items-center justify-between px-4">
                      <div className="h-4 w-40 rounded skeleton-shimmer" /><div className="h-4 w-20 rounded skeleton-shimmer" />
                    </div>
                  ))}
                </div>
              ) : resumo.esperando.length === 0 ? (
                <div className="flex flex-col items-center gap-1 px-4 py-5 text-center">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">Nada esperando resposta nesta semana</p>
                  <p className="text-xs text-muted-foreground">Os orçamentos novos aparecem aqui até virarem venda.</p>
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {resumo.esperando.slice(0, MAX_LINHAS).map(p => (
                    <LinhaPedido key={p.chave} pedido={p} maior={resumo.esperando[0].total}
                      comWhatsApp={resumo.esperando.slice(0, MAX_LINHAS).some(x => linkWhatsApp(x))} onClick={() => abrirPedido(p)} />
                  ))}
                </ul>
              )}
            </section>
          ))}
          {entregas.length > 0 && (
            <section className={PAINEL_CLS}>
              <CabecalhoPainel titulo="Próximas entregas"
                acao={{ label: 'Semanário', onClick: () => ir('/fechamento') }} />
              <ul className="divide-y divide-border/60">
                {entregas.slice(0, MAX_LINHAS).map(e => (
                  <LinhaEntrega key={e.pedido.chave} entrega={e} onClick={() => ir('/fechamento')} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <p className="home-enter mt-10 flex items-center gap-1.5 text-xs text-foreground/65"
        style={{ '--enter-delay': '700ms' } as React.CSSProperties}>
        <Command className="h-3 w-3" />
        <kbd className="rounded border border-border bg-muted/50 px-1 py-0.5 text-[10px] font-semibold">K</kbd>
        busca rápida em qualquer tela · Sombrear — Sistema de Gestão
      </p>

      <CommandPalette open={paletteOpen} onClose={closePalette} orcamentos={orcamentos} />
    </div>
  )
}
