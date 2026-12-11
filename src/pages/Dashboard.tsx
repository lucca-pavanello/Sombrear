import { useEffect, useState, useRef, Suspense, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { lazyComRecarga } from '@/lib/lazyComRecarga'
import { useNavigate, useLocation } from 'react-router-dom'
import { FileText, Bot, Calculator, Wallet, Sun, Moon, LogOut, ShieldCheck, BarChart2, ClipboardList, Package, Volume2, VolumeX, Sparkles, Tv2, TrendingUp, Users, UserRound, X, PackagePlus, Truck, AlertTriangle, CircleDollarSign, Scissors, Store, MessagesSquare } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTheme } from '@/hooks/useTheme'
import { useOrcamentos } from '@/hooks/useOrcamentos'
import { useAgenteIARealtime } from '@/hooks/useAgenteIA'
import { useConversasAoVivo } from '@/hooks/useConversas'
import { useProfile, usePendingCount } from '@/hooks/useProfile'
import { botaoDaBarra, gruposDaBarra, subDoCaminho } from '@/lib/estoque/abas'
import GavetaMaisEstoque, { BotaoMaisEstoque } from '@/components/estoque/GavetaMaisEstoque'
import { useToast } from '@/hooks/useToast'
import { useCommandPalette } from '@/hooks/useCommandPalette'
import Toaster from '@/components/ui/Toaster'
import CommandPalette from '@/components/shared/CommandPalette'
import AvatarInitials from '@/components/shared/AvatarInitials'
import SkeletonCard from '@/components/shared/SkeletonCard'
import TopLoadingBar from '@/components/shared/TopLoadingBar'
import { cn } from '@/lib/utils'
import { comTransicao } from '@/lib/viewTransition'
import { ADMIN_EMAIL, ESTOQUE_EMAIL } from '@/lib/constants'
import { useUiSound } from '@/hooks/useUiSound'
import { usePresence } from '@/hooks/usePresence'
import { haptic } from '@/lib/haptic'
import AICopilot from '@/components/shared/AICopilot'
import PresentationMode from '@/components/shared/PresentationMode'
import { useChatStore } from '@/components/estoque/chat/store'
import { isAIEstoqueEnabled } from '@/components/estoque/chat/featureFlag'

const TabPlanilha    = lazyComRecarga(() => import('@/components/tabs/TabPlanilha'))
// a aba Agente IA com as suas duas visões (Visão geral e Ligações)
const TabAgenteIA     = lazyComRecarga(() => import('@/components/agente/AbaAgente'))
// Calcular = Preço na hora (Simulador) + Orçamento completo (Cotação), com seletor de modo
const TabCalcular     = lazyComRecarga(() => import('@/components/tabs/TabCalcular'))

const TabAnalises     = lazyComRecarga(() => import('@/components/tabs/TabAnalises'))
const TabFechamento   = lazyComRecarga(() => import('@/components/tabs/TabFechamento'))
// o WhatsApp da loja atendido pelo dash (lista, conversa e detalhes do lead)
const TabConversas    = lazyComRecarga(() => import('@/components/tabs/TabConversas'))
const TabRelatorios   = lazyComRecarga(() => import('@/components/tabs/TabRelatorios'))
const TabEstoque      = lazyComRecarga(() => import('@/components/tabs/TabEstoque'))
const PainelAdmin     = lazyComRecarga(() => import('@/components/admin/PainelAdmin'))
const PermissoesView  = lazyComRecarga(() => import('@/components/admin/PermissoesView'))
// Minha conta = a ficha do EditProfileModal embutida na área Usuários
const EditProfileModal = lazyComRecarga(() => import('@/components/profile/EditProfileModal'))
const TabPrecos       = lazyComRecarga(() => import('@/components/admin/TabPrecos'))

const VALID_TABS = ['calcular-orcamento', 'planilha', 'agente-ia', 'usuarios', 'analises', 'estoque', 'relatorios', 'precos', 'fechamento', 'conversas']
const DEFAULT_TAB = 'calcular-orcamento'
function AskIATabBtn({ onMouseDown, onClick, active }: {
  onMouseDown: (e: React.MouseEvent<HTMLButtonElement>) => void
  onClick: () => void
  active: boolean
}) {
  return (
    <button
      onClick={onClick}
      onMouseDown={onMouseDown}
      title="Perguntar à IA"
      type="button"
      className={cn(
        'flex-[1.5] min-w-0 relative flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        'bg-brand-gradient hover:brightness-110 text-white shadow-brand',
        active && 'ring-2 ring-primary/40 ring-offset-1',
      )}
    >
      <Sparkles className="h-4 w-4 shrink-0" />
      <span className="hidden sm:inline truncate">Perguntar à IA</span>
    </button>
  )
}

// Área Estoque: abre o chat de estoque (drawer montado no TabEstoque)
function ChatIATabBtn({ onMouseDown }: { onMouseDown: (e: React.MouseEvent<HTMLButtonElement>) => void }) {
  const { abrir, aberto } = useChatStore()
  return <AskIATabBtn onMouseDown={onMouseDown} onClick={abrir} active={aberto} />
}

// "Lucca Pavanello" → "Lucca" (o e-mail entra quando não há nome)
function nomeCurto(p: { full_name?: string | null; email?: string | null }): string {
  const raw = p.full_name?.trim() || p.email?.split('@')[0] || ''
  const nome = raw.split(/\s+/)[0]
  return nome ? nome.charAt(0).toUpperCase() + nome.slice(1) : ''
}

const SECTION_LABELS: Record<string, string> = {
  'orcamento': 'Orçamentos',
  'calcular-orcamento': 'Orçamentos',
  'planilha': 'Orçamentos',
  'agente-ia': 'Agente IA',
  'analises': 'Relatórios',
  'relatorios': 'Relatórios',
  'estoque': 'Estoque',
  'usuarios': 'Usuários',
  'precos': 'Tabela de Preços',
  'fechamento': 'Semanário',
  'conversas': 'Conversas',
}

export default function Dashboard() {
  // — state primeiro, sempre, para conformidade com Rules of Hooks —
  const [unreadCount, setUnreadCount] = useState(0)
  const [showSplash, setShowSplash] = useState(true)
  const [splashFading, setSplashFading] = useState(false)
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 })
  const [orcPulse, setOrcPulse] = useState(false)
  const [scrollY, setScrollY] = useState(0)
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [presentationOpen, setPresentationOpen] = useState(false)
  const [tabVersions, setTabVersions] = useState<Record<string, number>>({})
  const [tabDir, setTabDir] = useState<'left' | 'right'>('right')
  const [adminSubDir, setAdminSubDir] = useState<'right' | 'left'>('right')
  const [focusResponsavel, setFocusResponsavel] = useState<string | null>(
    () => { try { return localStorage.getItem('sombrear-focus-responsavel') ?? null } catch { return null } }
  )
  const [focusOpen, setFocusOpen] = useState(false)
  const [tabUpdatePulse, setTabUpdatePulse] = useState<Set<string>>(new Set())
  // Ícone que viaja: a Home marca qual área recebeu o clique; o ícone de destino "recebe" o voo
  const [vtIcone, setVtIcone] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem('sombrear-vt-icone')
      sessionStorage.removeItem('sombrear-vt-icone')
      return v
    } catch { return null }
  })
  const prevUnreadRef = useRef(0)
  const prevAdminSubRef = useRef('usuarios')
  const tabBarRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<HTMLDivElement>(null)

  const uiSound = useUiSound()

  const [mountedTabs, setMountedTabs] = useState<Set<string>>(() => {
    const raw = window.location.pathname.replace(/^\//, '') || DEFAULT_TAB
    const initial = (raw === 'estoque' || raw.startsWith('estoque/')) ? 'estoque'
      : (raw === 'usuarios' || raw.startsWith('usuarios/')) ? 'usuarios'
      : raw.startsWith('orcamentos/') ? (raw.split('/')[1] || DEFAULT_TAB)
      : VALID_TABS.includes(raw) ? raw
      : DEFAULT_TAB
    return new Set([initial])
  })

  // — router —
  const navigate = useNavigate()
  const location = useLocation()

  // — dados e tema —
  const { isDark, toggle } = useTheme()
  const { toasts, toast, dismiss } = useToast()
  const { open: paletteOpen, close: closePalette } = useCommandPalette()
  const { data: profile, isLoading: profileLoading } = useProfile()
  const { data: pendingCount = 0 } = usePendingCount()
  const isAdmin = profile?.email === ADMIN_EMAIL || profile?.is_admin === true
  const canOrcamento = isAdmin || profile?.pode_orcamento === true
  const canEstoque = isAdmin || profile?.pode_estoque === true || profile?.email === ESTOQUE_EMAIL
  const canAgenteIA = isAdmin || profile?.pode_agente_ia === true
  const canPrecos = isAdmin || profile?.pode_precos === true
  const canFechamento = isAdmin || profile?.pode_fechamento === true
  const canConversas = isAdmin || profile?.pode_conversas === true
  const { data: orcamentos = [], isLoading, isError, refetch } = useOrcamentos(
    (novo) => {
      toast('success', `Novo orçamento: ${novo.cliente ?? novo.responsavel ?? 'sem identificação'}`)
      if (!document.hasFocus()) setUnreadCount((n) => n + 1)
    },
    () => {
      // Pulsa as tabs de dados quando um orçamento é atualizado/deletado via realtime
      ;['planilha'].forEach(id => {
        setTabUpdatePulse(prev => new Set([...prev, id]))
        setTimeout(() => setTabUpdatePulse(prev => { const n = new Set(prev); n.delete(id); return n }), 800)
      })
    }
  )

  // Leads novos do WhatsApp aparecem sozinhos (toast + pulse na aba Agente IA)
  useAgenteIARealtime({
    enabled: canAgenteIA,
    onNewLead: (lead) => {
      toast('info', `Novo lead do WhatsApp: ${lead.nome ?? lead.whatsapp ?? 'sem identificação'}`)
      if (!document.hasFocus()) setUnreadCount((n) => n + 1)
      setTabUpdatePulse(prev => new Set([...prev, 'agente-ia']))
      setTimeout(() => setTabUpdatePulse(prev => { const n = new Set(prev); n.delete('agente-ia'); return n }), 800)
    },
  })

  // Mensagem de cliente no WhatsApp: atualiza a aba Conversas, toca o aviso e, com a janela
  // fora de foco, soma no "(N)" do título. Só para quem tem a área.
  useConversasAoVivo({
    enabled: canConversas,
    aoReceber: () => { if (!document.hasFocus()) setUnreadCount((n) => n + 1) },
  })

  const rawPath = location.pathname.replace(/^\//, '')
  const isEstoquePath = rawPath === 'estoque' || rawPath.startsWith('estoque/')
  // Usuários: todo mundo vê a própria conta; o admin ainda tem a visão geral e as Permissões
  const isUsuariosPath = rawPath === 'usuarios' || rawPath.startsWith('usuarios/')
  // `/estoque` sozinho abre em Sobras (antes caía na Visão Geral, hoje Resumo, na gaveta Mais)
  const estoqueSub = isEstoquePath ? subDoCaminho(rawPath) : 'sobras'
  const usuariosSub = !isAdmin ? 'minha-conta'
    : isUsuariosPath ? (rawPath.split('/')[1] || 'usuarios') : 'usuarios'
  const isOrcamentoPath = rawPath === 'orcamentos' || rawPath.startsWith('orcamentos/')
  const orcamentoSub = isOrcamentoPath ? (rawPath.split('/')[1] || DEFAULT_TAB) : null
  const tabFromUrl = isEstoquePath ? 'estoque'
    : isUsuariosPath ? 'usuarios'
    : isOrcamentoPath ? (orcamentoSub ?? DEFAULT_TAB)
    : (rawPath || DEFAULT_TAB)
  const ORCAMENTO_TABS = ['calcular-orcamento', 'planilha']
  const RELATORIOS_TABS = ['relatorios', 'analises']
  // Enquanto o perfil carrega, não redireciona — evita flash para quem abre uma área direto pela URL
  const activeTab = VALID_TABS.includes(tabFromUrl)
    && (tabFromUrl !== 'precos' || canPrecos || profileLoading)
    && (tabFromUrl !== 'estoque' || canEstoque || profileLoading)
    && (tabFromUrl !== 'agente-ia' || canAgenteIA || profileLoading)
    && (tabFromUrl !== 'fechamento' || canFechamento || profileLoading)
    && (tabFromUrl !== 'conversas' || canConversas || profileLoading)
    && (!RELATORIOS_TABS.includes(tabFromUrl) || canOrcamento || canFechamento || profileLoading)
    && (!ORCAMENTO_TABS.includes(tabFromUrl) || canOrcamento || profileLoading)
    ? tabFromUrl
    : DEFAULT_TAB
  // Conversas ocupa a tela inteira como o WhatsApp Web: sem barra de abas, sem largura máxima
  const telaCheia = activeTab === 'conversas' && canConversas
  const others = usePresence(profile ?? null, activeTab)

  const focusedOrcamentos = useMemo(
    () => focusResponsavel ? orcamentos.filter(o => o.responsavel === focusResponsavel) : orcamentos,
    [orcamentos, focusResponsavel]
  )

  const responsaveisUnicos = useMemo(
    () => [...new Set(orcamentos.map(o => o.responsavel))].filter(Boolean).sort(),
    [orcamentos]
  )

  function setFocus(nome: string | null) {
    setFocusResponsavel(nome)
    setFocusOpen(false)
    try {
      if (nome) localStorage.setItem('sombrear-focus-responsavel', nome)
      else localStorage.removeItem('sombrear-focus-responsavel')
    } catch { /* noop */ }
  }

  function timeAgo(ms: number): string {
    const s = Math.floor((Date.now() - ms) / 1000)
    if (s < 60) return `há ${s}s`
    const m = Math.floor(s / 60)
    if (m < 60) return `há ${m}min`
    return `há ${Math.floor(m / 60)}h`
  }

  useEffect(() => {
    const ADMIN_ORDER = ['usuarios', 'permissoes', 'minha-conta']
    const prev = prevAdminSubRef.current
    if (prev !== usuariosSub) {
      setAdminSubDir(ADMIN_ORDER.indexOf(usuariosSub) > ADMIN_ORDER.indexOf(prev) ? 'right' : 'left')
      prevAdminSubRef.current = usuariosSub
    }
  }, [usuariosSub])

  // Depois que o voo termina, solta o nome (evita shared element duplicado em transições futuras)
  useEffect(() => {
    if (!vtIcone) return
    const t = setTimeout(() => setVtIcone(null), 600)
    return () => clearTimeout(t)
  }, [vtIcone])
  // Voo de volta: ao clicar em ← Início, o ícone da área atual vira o shared element
  const [vtVolta, setVtVolta] = useState(false)
  const vtStyle = (cond: boolean) =>
    cond ? ({ viewTransitionName: 'icone-area' } as React.CSSProperties) : undefined

  function voltarInicio() {
    const area = isEstoqueArea ? 'estoque'
      : isUsuariosPath ? 'usuarios'
      : activeTab === 'agente-ia' ? 'agente-ia'
      : activeTab === 'precos' ? 'precos'
      : activeTab === 'fechamento' ? 'fechamento'
      : activeTab === 'conversas' ? 'conversas'
      : RELATORIOS_TABS.includes(activeTab) ? 'relatorios'
      : isOrcamentoArea ? 'orcamento' : null
    if (area) {
      try { sessionStorage.setItem('sombrear-vt-icone', area) } catch { /* voa sem aviso */ }
      flushSync(() => setVtVolta(true))
    }
    comTransicao(() => navigate('/'))
  }

  function handleTabChange(id: string) {
    const nextIdx = TABS.findIndex(t => t.id === id)
    const prevIdx = TABS.findIndex(t => t.id === activeTab)
    setTabDir(nextIdx >= prevIdx ? 'right' : 'left')
    uiSound.play('tab')
    haptic('light')
    setUnreadCount(0)
    setTabVersions(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
    const path = id === 'orcamento' ? `/orcamentos/${DEFAULT_TAB}`
      : ORCAMENTO_TABS.includes(id) ? `/orcamentos/${id}`
      : `/${id}`
    navigate(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleThemeToggle(e: React.MouseEvent) {
    const x = e.clientX
    const y = e.clientY
    type DocVT = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
    const doc = document as DocVT
    if (!doc.startViewTransition) { toggle(); return }
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    const vt = doc.startViewTransition(() => { toggle() })
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 400, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
      )
    })
  }

  function handleTabRipple(e: React.MouseEvent<HTMLButtonElement>) {
    const btn = e.currentTarget
    const rect = btn.getBoundingClientRect()
    const ripple = document.createElement('span')
    ripple.className = 'tab-ripple'
    ripple.style.left = `${e.clientX - rect.left}px`
    ripple.style.top  = `${e.clientY - rect.top}px`
    btn.appendChild(ripple)
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true })
  }

  useEffect(() => {
    const section = SECTION_LABELS[activeTab] ?? 'Sombrear'
    document.title = unreadCount > 0 ? `(${unreadCount}) Sombrear - ${section}` : `Sombrear - ${section}`
  }, [unreadCount, activeTab])

  useEffect(() => {
    function handleFocus() { setUnreadCount(0) }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [])

  // Toasts emitidos fora da árvore React (ex.: QueryCache onError em main.tsx)
  useEffect(() => {
    function onAppToast(e: Event) {
      const d = (e as CustomEvent<{ type?: 'success' | 'error' | 'info'; message?: string }>).detail
      if (d?.message) toast(d.type ?? 'info', d.message)
    }
    window.addEventListener('app-toast', onAppToast)
    return () => window.removeEventListener('app-toast', onAppToast)
  }, [toast])

  // Atalhos de teclado globais
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      const active = document.activeElement
      const inField = active && (
        active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        (active as HTMLElement).isContentEditable
      )
      if (inField) return
      // '/' → foca o campo de busca
      if (e.key === '/') {
        e.preventDefault()
        const el = document.getElementById('filter-search-input') as HTMLInputElement | null
        el?.focus()
        el?.select()
      }
      // 'p' → modo apresentação
      if (e.key === 'p' || e.key === 'P') {
        setPresentationOpen(v => !v)
      }
      // 'f' → abre/fecha seletor de Modo Foco
      if (e.key === 'f' || e.key === 'F') {
        setFocusOpen(v => !v)
      }
      // 'Escape' → sai do Modo Foco (se estiver ativo e sem outros modais abertos)
      if (e.key === 'Escape' && focusResponsavel && !copilotOpen && !presentationOpen) {
        setFocus(null)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [activeTab, focusResponsavel, copilotOpen, presentationOpen])

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (focusRef.current && !focusRef.current.contains(e.target as Node)) setFocusOpen(false)
    }
    if (focusOpen) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [focusOpen])

  useEffect(() => {
    setMountedTabs(prev => {
      if (prev.has(activeTab)) return prev
      // Não monta abas restritas enquanto o perfil está carregando ou sem permissão
      if (activeTab === 'usuarios' && profileLoading) return prev
      if (activeTab === 'precos' && (profileLoading || !canPrecos)) return prev
      if (activeTab === 'agente-ia' && (profileLoading || !canAgenteIA)) return prev
      if (activeTab === 'conversas' && (profileLoading || !canConversas)) return prev
      if (activeTab === 'calcular-orcamento' && (profileLoading || !canOrcamento)) return prev
      if (activeTab === 'estoque' && (profileLoading || !canEstoque)) return prev
      return new Set([...prev, activeTab])
    })
  }, [activeTab, isAdmin, canEstoque, canPrecos, canAgenteIA, canConversas, canOrcamento, profileLoading])

  // URLs antigas continuam funcionando: Agente IA e Tabela de Preços viraram áreas próprias,
  // e o custo dos materiais saiu do Estoque para a Tabela de Preços › Custo de materiais.
  // Orçamentos virou Calcular · Orçamentos (Simulador, Lista e Custos foram absorvidos).
  // O Acompanhar virou o filtro "Sem resposta" da lista de pedidos.
  useEffect(() => {
    if (rawPath === 'orcamentos/acompanhar' || rawPath === 'acompanhar')
      navigate('/orcamentos/planilha?filtro=sem-resposta', { replace: true })
    if (rawPath === 'orcamentos/agente-ia') navigate('/agente-ia', { replace: true })
    if (rawPath === 'admin/precos') navigate('/precos', { replace: true })
    // a antiga área Admin virou Usuários (/admin/permissoes → /usuarios/permissoes)
    else if (rawPath === 'admin' || rawPath.startsWith('admin/'))
      navigate(`/usuarios${rawPath.slice('admin'.length)}${location.search}`, { replace: true })
    if (rawPath === 'orcamentos/simulador' || rawPath === 'simulador')
      navigate('/orcamentos/calcular-orcamento?modo=na-hora', { replace: true })
    // as rotas abaixo dependem de quem é o usuário: espera o perfil
    if (profileLoading) return
    if (rawPath === 'orcamentos/orcamentos')
      navigate(canOrcamento || canFechamento ? '/analises' : '/orcamentos/planilha', { replace: true })
    if (rawPath === 'orcamentos/calculo-custo' || rawPath === 'calculo-custo' || rawPath === 'estoque/custos')
      navigate(isAdmin ? '/precos?secao=custos' : '/orcamentos/planilha', { replace: true })
  }, [rawPath, navigate, profileLoading, isAdmin, canOrcamento, canFechamento])

  useEffect(() => {
    // Preload apenas dos chunks que o perfil do usuário pode realmente abrir —
    // evita baixar Estoque/Admin (e suas libs) para quem só usa orçamentos
    if (profileLoading) return
    const preload = () => {
      if (canOrcamento) {
        import('@/components/tabs/TabPlanilha')
        import('@/components/tabs/TabCalcular')
        import('@/components/tabs/TabCotacao')
        import('@/components/tabs/TabAnalises')
      }
      if (canAgenteIA) import('@/components/agente/AbaAgente')
      if (canConversas) import('@/components/tabs/TabConversas')
      if (isAdmin) import('@/components/admin/PainelAdmin')
      if (canPrecos) import('@/components/admin/TabPrecos')
      if (canEstoque) import('@/components/tabs/TabEstoque')
    }
    if ('requestIdleCallback' in window) {
      const id = (window as Window & { requestIdleCallback: (cb: () => void, opts?: object) => number })
        .requestIdleCallback(preload, { timeout: 3000 })
      return () => (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(id)
    } else {
      const t = setTimeout(preload, 2000)
      return () => clearTimeout(t)
    }
  }, [profileLoading, canOrcamento, canEstoque, canAgenteIA, canConversas, canPrecos, isAdmin])

  // ── Splash screen: some quando dados carregam ──
  useEffect(() => {
    if (!isLoading && showSplash) {
      setSplashFading(true)
      const t = setTimeout(() => setShowSplash(false), 400)
      return () => clearTimeout(t)
    }
  }, [isLoading, showSplash])


  // ── Badge pulse no tab Orçamentos quando novo orçamento chega ──
  useEffect(() => {
    if (unreadCount > prevUnreadRef.current) {
      setOrcPulse(true)
      const t = setTimeout(() => setOrcPulse(false), 600)
      return () => clearTimeout(t)
    }
    prevUnreadRef.current = unreadCount
  }, [unreadCount])

  // ── Parallax background orbs ──
  useEffect(() => {
    function onScroll() { setScrollY(window.scrollY) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // ── Favicon badge ──
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 64; canvas.height = 64
    const ctx = canvas.getContext('2d')!
    // Draw orange rounded square
    const r = 12
    const [x, y, w, h] = [2, 2, 60, 60]
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r)
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r)
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r)
    ctx.closePath()
    ctx.fillStyle = '#E8701A'
    ctx.fill()
    ctx.fillStyle = 'white'
    ctx.font = 'bold 40px system-ui'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('S', 32, 35)
    if (unreadCount > 0) {
      ctx.beginPath()
      ctx.arc(51, 13, 13, 0, Math.PI * 2)
      ctx.fillStyle = '#EF4444'
      ctx.fill()
      ctx.fillStyle = 'white'
      ctx.font = 'bold 13px system-ui'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(unreadCount > 9 ? '9+' : String(unreadCount), 51, 13)
    }
    let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.href = canvas.toDataURL()
  }, [unreadCount])


  // ── Sliding tab indicator ──
  useEffect(() => {
    const bar = tabBarRef.current
    if (!bar) return
    requestAnimationFrame(() => {
      const indicatorTab = isEstoquePath ? botaoDaBarra(estoqueSub) : (isUsuariosPath && isAdmin) ? usuariosSub : activeTab
      const activeBtn = bar.querySelector(`[data-tab="${indicatorTab}"]`) as HTMLButtonElement | null
      if (!activeBtn) return
      const barRect = bar.getBoundingClientRect()
      const btnRect = activeBtn.getBoundingClientRect()
      setTabIndicator({
        left: btnRect.left - barRect.left + bar.scrollLeft,
        width: btnRect.width,
      })
      // mobile: a barra rola na horizontal — garante a aba ativa visível
      if (bar.scrollWidth > bar.clientWidth) {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      }
    })
  }, [activeTab, estoqueSub, isEstoquePath, usuariosSub, isUsuariosPath, isAdmin])

  const TABS = useMemo(() => [
    ...(canOrcamento ? [{ id: 'orcamento', label: 'Orçamentos', icon: FileText, badge: unreadCount }] : []),
    // sem número na aba: o "abaixo do mínimo" vinha da contagem de abril e ninguém atendia
    ...(canEstoque ? [{ id: 'estoque', label: 'Estoque', icon: Package, badge: 0 }] : []),
    { id: 'usuarios', label: 'Usuários', icon: Users, badge: isAdmin ? pendingCount : 0 },
  ], [isAdmin, canOrcamento, canEstoque, pendingCount, unreadCount])

  const RELATORIOS_SUBTABS = useMemo(() => [
    { id: 'relatorios', label: 'Por canal', icon: BarChart2  },
    { id: 'analises',   label: 'Análises',  icon: TrendingUp },
  ], [])

  const ADMIN_SUBTABS = useMemo(() => [
    { id: 'usuarios',   label: 'Usuários',   icon: Users },
    { id: 'permissoes', label: 'Permissões', icon: ShieldCheck },
    { id: 'minha-conta', label: 'Minha conta', icon: UserRound },
  ], [])

  // Estoque: nome, grupo e ordem moram em `@/lib/estoque/abas`; aqui só o ícone
  const ICONE_ESTOQUE: Record<string, typeof Package> = {
    'sobras': Scissors, 'mercado-livre': Store, 'produtos': Package, 'fornecedores': Truck, 'entradas': PackagePlus,
  }
  const ESTOQUE_GRUPOS = useMemo(() => gruposDaBarra(), [])
  const [maisEstoqueAberto, setMaisEstoqueAberto] = useState(false)
  useEffect(() => { setMaisEstoqueAberto(false) }, [estoqueSub, isEstoquePath])

  const ORCAMENTO_SUBTABS: { id: string; label: string; icon: typeof Calculator; badge?: number }[] = useMemo(() => [
    { id: 'calcular-orcamento', label: 'Calcular',   icon: Calculator    },
    { id: 'planilha',           label: 'Orçamentos', icon: ClipboardList },
  ], [])

  const isEstoqueArea = isEstoquePath
  // só o admin tem sub-abas; o usuário comum cai na área solo "Minha conta"
  const isUsuariosArea = isUsuariosPath && isAdmin
  const isOrcamentoArea = isOrcamentoPath || ORCAMENTO_TABS.includes(rawPath)
  const isRelatoriosArea = RELATORIOS_TABS.includes(activeTab) && !isOrcamentoPath

  function MagneticBtn({ children, style, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
    const [off, setOff] = useState({ x: 0, y: 0 })
    function onMove(e: React.MouseEvent<HTMLButtonElement>) {
      const r = e.currentTarget.getBoundingClientRect()
      setOff({ x: (e.clientX - (r.left + r.width / 2)) * 0.38, y: (e.clientY - (r.top + r.height / 2)) * 0.38 })
    }
    function onLeave() { setOff({ x: 0, y: 0 }) }
    const isResting = off.x === 0 && off.y === 0
    return (
      <button
        {...props}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        style={{ transform: `translate(${off.x}px,${off.y}px)`, transition: isResting ? 'transform 300ms ease' : 'transform 80ms ease', ...style }}
      >
        {children}
      </button>
    )
  }

  function TabSkeleton() {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <SkeletonCard /><SkeletonCard /><SkeletonCard />
        <SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
    )
  }

  function SkeletonForm() {
    return (
      <div className="space-y-4">
        <div className="h-7 w-48 rounded-lg skeleton-shimmer" />
        {[1,2,3,4].map(i => (
          <div key={i} className="rounded-xl border bg-card p-4 space-y-3">
            <div className="h-2.5 w-24 rounded skeleton-shimmer" />
            <div className="h-10 w-full rounded-lg skeleton-shimmer" />
          </div>
        ))}
        <div className="rounded-xl border bg-card p-5 space-y-3">
          <div className="h-2.5 w-32 rounded skeleton-shimmer" />
          <div className="h-8 w-40 rounded-lg skeleton-shimmer" />
        </div>
      </div>
    )
  }

  function SkeletonTable() {
    return (
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <div className="h-9 flex-1 max-w-xs rounded-lg skeleton-shimmer" />
          <div className="h-9 w-32 rounded-xl skeleton-shimmer" />
        </div>
        <div className="divide-y divide-border">
          {[1,2,3,4,5,6,7,8].map(i => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <div className="h-3 w-12 rounded skeleton-shimmer shrink-0" />
              <div className="h-3 flex-1 rounded skeleton-shimmer" />
              <div className="h-3 w-20 rounded skeleton-shimmer shrink-0" />
              <div className="h-3 w-16 rounded skeleton-shimmer shrink-0" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  function SkeletonKPITable() {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-7">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
          <SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
        <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <div className="h-9 flex-1 max-w-xs rounded-lg skeleton-shimmer" />
            <div className="h-9 w-32 rounded-xl skeleton-shimmer" />
          </div>
          <div className="divide-y divide-border">
            {[1,2,3,4,5].map(i => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <div className="h-3 w-12 rounded skeleton-shimmer shrink-0" />
                <div className="h-3 flex-1 rounded skeleton-shimmer" />
                <div className="h-3 w-20 rounded skeleton-shimmer shrink-0" />
                <div className="h-3 w-16 rounded skeleton-shimmer shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  function SkeletonCharts() {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border bg-card shadow-sm p-4 h-64 skeleton-shimmer" />
          <div className="rounded-xl border bg-card shadow-sm p-4 h-64 skeleton-shimmer" />
        </div>
        <div className="rounded-xl border bg-card shadow-sm p-4 h-48 skeleton-shimmer" />
      </div>
    )
  }

  return (
    <>
    {/* ── Splash Screen ── */}
    {showSplash && (
      <div
        className={cn(
          'fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background',
          splashFading && 'splash-overlay-out',
        )}
      >
        <div className="splash-icon-pulse flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient shadow-brand">
          <span className="font-display text-3xl font-bold text-white">S</span>
        </div>
        <h2 className="mt-5 font-display text-xl font-bold text-foreground">Sombrear</h2>
        <p className="mt-1 text-sm text-muted-foreground">Carregando dados…</p>
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-muted">
          <div className="splash-progress-bar h-1 rounded-full bg-primary" />
        </div>
      </div>
    )}

    <div className={cn('bg-background', telaCheia ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh')}>
      {/* Background: dot grid + orbs de glassmorphism */}
      <div className="dot-grid fixed inset-0 -z-10 pointer-events-none" />
      <div
        className="fixed -z-10 pointer-events-none -top-40 -right-40 h-[550px] w-[550px] rounded-full bg-primary/[0.06] dark:bg-primary/[0.10] blur-3xl"
        style={{ transform: `translateY(${scrollY * 0.15}px)` }}
      />
      <div
        className="fixed -z-10 pointer-events-none -bottom-40 -left-40 h-[650px] w-[650px] rounded-full bg-amber-400/[0.05] dark:bg-amber-400/[0.08] blur-3xl"
        style={{ transform: `translateY(${-scrollY * 0.10}px)` }}
      />

      {/* Header */}
      <header className="header-aurora sticky top-0 z-50 border-b border-primary/15 bg-gradient-to-r from-card via-card to-primary/[0.04] backdrop-blur-md shadow-sm">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient shadow-brand">
              <span className="font-display text-base font-bold text-white">S</span>
            </div>
            <div>
              <h1 className="font-display text-lg font-bold leading-none text-foreground">Sombrear</h1>
            </div>
          </div>

          <div className="flex items-center gap-1">

            {/* ── Grupo 1: Data ── */}
            <span className="hidden sm:block text-xs text-muted-foreground tabular-nums px-1">
              {new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>

            <span className="hidden sm:block h-4 w-px bg-border/50 mx-1.5" />

            {/* ── Grupo 2: Social — Presence + Foco ── */}
            {others.length > 0 && (
              <div className="hidden sm:flex items-center mr-1 relative group/presence">
                {others.slice(0, 3).map((u, idx) => (
                  <div key={u.id} className="relative ring-2 ring-emerald-400 rounded-full" style={{ marginLeft: idx === 0 ? 0 : '-6px', zIndex: 3 - idx }}>
                    <AvatarInitials name={u.name} size="sm" />
                    <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-background animate-pulse" />
                  </div>
                ))}
                {others.length > 3 && (
                  <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">+{others.length - 3}</span>
                )}
                {/* Hover card */}
                <div className="absolute top-full right-0 mt-2 z-50 hidden group-hover/presence:flex flex-col gap-1.5 min-w-[200px] rounded-xl border border-border bg-card shadow-elevated p-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-1.5 pb-1">Online agora</p>
                  {others.map(u => (
                    <div key={u.id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-muted/60 transition-colors">
                      <AvatarInitials name={u.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground truncate">{u.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {SECTION_LABELS[u.tab] ?? u.tab}{u.at ? ` · ${timeAgo(u.at)}` : ''}
                        </p>
                      </div>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modo Foco */}
            <div ref={focusRef} className="relative">
              <MagneticBtn
                onClick={() => setFocusOpen(v => !v)}
                className={cn(
                  'rounded-lg p-2 transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                  focusResponsavel
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
                title="Modo Foco (F)"
                aria-label="Modo Foco"
              >
                <Users className="h-4 w-4" />
              </MagneticBtn>
              {focusOpen && responsaveisUnicos.length > 0 && (
                <div className="absolute top-full right-0 mt-1 z-50 min-w-[160px] rounded-xl border border-border bg-card shadow-elevated py-1 animate-in fade-in slide-in-from-top-1 duration-150">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-3 py-1.5">Focar em</p>
                  {responsaveisUnicos.map(nome => (
                    <button
                      key={nome}
                      onClick={() => setFocus(focusResponsavel === nome ? null : nome)}
                      className={cn(
                        'w-full flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-muted transition-colors',
                        focusResponsavel === nome && 'text-primary font-semibold bg-primary/5'
                      )}
                    >
                      <AvatarInitials name={nome} size="sm" />
                      {nome}
                      {focusResponsavel === nome && <span className="ml-auto text-[10px] text-primary/60">ativo</span>}
                    </button>
                  ))}
                  {focusResponsavel && (
                    <button
                      onClick={() => setFocus(null)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:bg-muted border-t border-border/50"
                    >
                      <X className="h-3 w-3" />Sair do modo foco
                    </button>
                  )}
                </div>
              )}
            </div>

            <span className="h-4 w-px bg-border/50 mx-1.5" />

            {/* ── Grupo 3: Ferramentas — Apresentação, Copilot, Som, Tema ── */}
            <MagneticBtn
              onClick={() => setPresentationOpen(true)}
              className="hidden sm:inline-flex rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              aria-label="Modo Apresentação"
              title="Modo Apresentação (P)"
            >
              <Tv2 className="h-4 w-4" />
            </MagneticBtn>

            <MagneticBtn
              onClick={() => setCopilotOpen(v => !v)}
              className={cn(
                'rounded-lg p-2 transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                copilotOpen
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
              aria-label="Copilot IA"
              title="Copilot Sombrear (IA)"
            >
              <Sparkles className="h-4 w-4" />
            </MagneticBtn>

            <MagneticBtn
              onClick={uiSound.toggle}
              className="hidden sm:inline-flex rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              aria-label={uiSound.enabled ? 'Desativar sons' : 'Ativar sons'}
              title={uiSound.enabled ? 'Sons ativos' : 'Sons desativados'}
            >
              {uiSound.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </MagneticBtn>

            <MagneticBtn
              onClick={handleThemeToggle}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </MagneticBtn>

            <span className="h-4 w-px bg-border/50 mx-1.5" />

            {/* ── Grupo 4: Usuário — Admin badge, Avatar, Sair ── */}
            {isAdmin && pendingCount > 0 && (
              <button
                onClick={() => handleTabChange('usuarios')}
                className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground hover:scale-110 transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                title="Aprovações pendentes"
                aria-label="Aprovações pendentes"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                  {pendingCount}
                </span>
              </button>
            )}

            {profile && (
              <button
                onClick={() => { uiSound.play('tab'); haptic('light'); navigate('/usuarios/minha-conta') }}
                className="group flex items-center gap-2 rounded-full pr-0 md:pr-2.5 hover:bg-muted transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                title="Minha conta"
                aria-label="Minha conta"
              >
                <span className="relative">
                  <AvatarInitials name={profile.full_name || profile.email} size="sm" />
                  {isAdmin && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary ring-1 ring-background">
                      <ShieldCheck className="h-2 w-2 text-white" />
                    </span>
                  )}
                </span>
                <span className="hidden md:inline max-w-[9rem] truncate text-sm font-medium text-muted-foreground group-hover:text-foreground">
                  {nomeCurto(profile)}
                </span>
              </button>
            )}

            <MagneticBtn
              onClick={() => supabase.auth.signOut()}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </MagneticBtn>
          </div>
        </div>
      </header>

      {/* Modo Foco banner */}
      {focusResponsavel && (
        <div className="border-b border-primary/20 bg-primary/5 px-4 md:px-6 py-2 flex items-center gap-3">
          <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse shrink-0" />
          <span className="text-xs font-semibold text-primary/80 uppercase tracking-widest">Modo Foco</span>
          <AvatarInitials name={focusResponsavel} size="sm" />
          <span className="font-semibold text-sm text-foreground flex-1">{focusResponsavel}</span>
          <span className="text-xs text-muted-foreground hidden sm:block">
            {focusedOrcamentos.length} orçamento{focusedOrcamentos.length !== 1 ? 's' : ''} · apenas dados deste responsável
          </span>
          <button
            onClick={() => setFocus(null)}
            className="rounded-lg p-1.5 text-primary/60 hover:bg-primary/10 hover:text-primary transition-colors"
            title="Sair do Modo Foco (Esc)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <TopLoadingBar />

      {/* Banner de erro: sem ele, uma falha na query principal renderizava o dash vazio em silêncio */}
      {isError && (
        <div className="mx-auto max-w-[1600px] px-4 pt-4 md:px-6">
          <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
            <p className="flex-1 text-sm text-foreground">Não foi possível carregar os orçamentos. Verifique sua conexão.</p>
            <button
              onClick={() => refetch()}
              className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      <main className={telaCheia ? 'flex min-h-0 w-full flex-1 flex-col' : 'mx-auto max-w-[1600px] px-4 py-4 md:px-6 md:py-6'}>
        {/* Tabs (em Conversas some: o "← Início" fica no alto da lista) */}
        <div ref={tabBarRef} className={cn('mb-6 relative flex gap-1 rounded-xl bg-muted/60 p-1 overflow-x-auto scrollbar-none', telaCheia && 'hidden')}>
          {/* Botão Início */}
          <button
            onClick={voltarInicio}
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-card/50 transition-all duration-100 whitespace-nowrap active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            title="Voltar ao início"
          >
            <span className="hidden sm:inline">← Início</span>
            <span className="sm:hidden">←</span>
          </button>
          <span className="w-px self-stretch bg-border/50 mx-0.5" />
          {/* Sliding underline indicator */}
          {tabIndicator.width > 0 && (
            <div
              className="tab-indicator pointer-events-none absolute bottom-1.5 left-0 h-0.5 w-24 rounded-full bg-primary/70"
              style={{
                transform: `translateX(${tabIndicator.left + 6}px) scaleX(${Math.max(tabIndicator.width - 12, 0) / 96})`,
                transformOrigin: 'left center',
              }}
            />
          )}
          {/* Estoque: grupos numa linha só, legenda pequena em cima (mesmo padrão da Tabela de Preços) */}
          {isEstoqueArea && ESTOQUE_GRUPOS.map((g, gi) => (
            <div key={g.grupo} className={cn('flex shrink-0 flex-col gap-1 md:flex-1', gi > 0 && 'ml-1 border-l border-border pl-1.5')}>
              <span className="whitespace-nowrap px-2 pt-0.5 text-[10px] font-semibold uppercase leading-none tracking-wider text-muted-foreground/70">{g.grupo}</span>
              <div className="flex gap-1">
                {g.abas.map(({ id, label }) => {
                  const Icon = ICONE_ESTOQUE[id] ?? Package
                  return (
                    <button
                      key={id}
                      data-tab={id}
                      onClick={() => {
                        uiSound.play('tab')
                        haptic('light')
                        navigate(`/estoque/${id}`)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                      onMouseDown={handleTabRipple}
                      title={label}
                      aria-current={estoqueSub === id ? 'page' : undefined}
                      className={cn(
                        'relative flex shrink-0 min-w-[60px] md:flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                        estoqueSub === id
                          ? 'bg-card text-primary shadow-elevated'
                          : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" style={vtStyle((vtIcone === 'estoque' || vtVolta) && estoqueSub === id)} />
                      <span className="hidden sm:inline truncate">{label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {isEstoqueArea && (
            <div className="ml-1 flex shrink-0 flex-col justify-end border-l border-border pl-1.5">
              <BotaoMaisEstoque
                sub={estoqueSub}
                aberto={maisEstoqueAberto}
                onClick={() => { uiSound.play('tab'); setMaisEstoqueAberto(a => !a) }}
                onMouseDown={handleTabRipple}
              />
            </div>
          )}
          {isEstoqueArea && isAIEstoqueEnabled() && (
            <ChatIATabBtn onMouseDown={handleTabRipple} />
          )}
          {isUsuariosArea && ADMIN_SUBTABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              data-tab={id}
              onClick={() => {
                uiSound.play('tab')
                haptic('light')
                navigate(`/usuarios/${id}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onMouseDown={handleTabRipple}
              title={label}
              className={cn(
                'relative flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                usuariosSub === id
                  ? 'bg-card text-primary shadow-elevated'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" style={vtStyle((vtIcone === 'usuarios' || vtVolta) && usuariosSub === id)} />
              <span className="hidden sm:inline truncate">{label}</span>
            </button>
          ))}
          {/* ORÇAMENTO SUBTABS */}
          {isOrcamentoArea && ORCAMENTO_SUBTABS.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              data-tab={id}
              onClick={() => {
                uiSound.play('tab')
                haptic('light')
                navigate(`/orcamentos/${id}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onMouseDown={handleTabRipple}
              title={label}
              className={cn(
                'relative flex shrink-0 min-w-[60px] md:flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                activeTab === id
                  ? 'bg-card text-primary shadow-elevated'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" style={vtStyle((vtIcone === 'orcamento' || vtVolta) && activeTab === id)} />
              <span className="hidden sm:inline truncate">{label}</span>
              {!!badge && badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
              {tabUpdatePulse.has(id) && (
                <span className="absolute inset-0 rounded-lg border-2 border-primary/50 pointer-events-none animate-[tabPulseHalo_800ms_ease-out_forwards]" />
              )}
            </button>
          ))}
          {isOrcamentoArea && (
            <AskIATabBtn
              onMouseDown={handleTabRipple}
              onClick={() => setCopilotOpen(v => !v)}
              active={copilotOpen}
            />
          )}

          {/* RELATÓRIOS SUBTABS */}
          {isRelatoriosArea && RELATORIOS_SUBTABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              data-tab={id}
              onClick={() => {
                uiSound.play('tab')
                haptic('light')
                navigate(`/${id}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onMouseDown={handleTabRipple}
              title={label}
              className={cn(
                'relative flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                activeTab === id
                  ? 'bg-card text-primary shadow-elevated'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" style={vtStyle((vtIcone === 'relatorios' || vtVolta) && activeTab === id)} />
              <span className="hidden sm:inline truncate">{label}</span>
            </button>
          ))}
          {/* ÁREAS SOLO: dentro delas só existe a própria área — navegação entre áreas é pelo Início */}
          {(activeTab === 'agente-ia' || activeTab === 'precos' || activeTab === 'fechamento' || activeTab === 'conversas'
            || (activeTab === 'usuarios' && !isUsuariosArea)) ? (
            <button
              data-tab={activeTab}
              className="relative flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap bg-card text-primary shadow-elevated cursor-default"
            >
              {activeTab === 'usuarios'
                ? <><UserRound className="h-4 w-4 shrink-0" style={vtStyle(vtIcone === 'usuarios' || (vtVolta && activeTab === 'usuarios'))} />Minha conta</>
                : activeTab === 'fechamento'
                ? <><Wallet className="h-4 w-4 shrink-0" style={vtStyle(vtIcone === 'fechamento' || (vtVolta && activeTab === 'fechamento'))} />Semanário</>
                : activeTab === 'conversas'
                ? <><MessagesSquare className="h-4 w-4 shrink-0" style={vtStyle(vtIcone === 'conversas' || (vtVolta && activeTab === 'conversas'))} />Conversas</>
                : activeTab === 'agente-ia'
                ? <><Bot className="h-4 w-4 shrink-0" style={vtStyle(vtIcone === 'agente-ia' || (vtVolta && activeTab === 'agente-ia'))} />Agente IA</>
                : <><CircleDollarSign className="h-4 w-4 shrink-0" style={vtStyle(vtIcone === 'precos' || (vtVolta && activeTab === 'precos'))} />Tabela de Preços</>}
            </button>
          ) : (
          /* SECTION TABS (fallback) */
          !isOrcamentoArea && !isEstoqueArea && !isUsuariosArea && !isRelatoriosArea && (
            TABS.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                data-tab={id}
                onClick={() => handleTabChange(id)}
                onMouseDown={handleTabRipple}
                title={label}
                className={cn(
                  'relative flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-100 whitespace-nowrap active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                  activeTab === id
                    ? 'bg-card text-primary shadow-elevated'
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/50',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
                {badge > 0 && (
                  <span className="flex h-4 min-w-[1rem] px-1 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
                {id === 'orcamento' && orcPulse && (
                  <span className="badge-ping-once absolute inset-0 rounded-lg border-2 border-primary/60 pointer-events-none" />
                )}
              </button>
            ))
          ))}
        </div>

        {isEstoqueArea && maisEstoqueAberto && !telaCheia && (
          <GavetaMaisEstoque
            sub={estoqueSub}
            onEscolher={(id) => {
              uiSound.play('tab')
              haptic('light')
              setMaisEstoqueAberto(false)
              navigate(`/estoque/${id}`)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            onFechar={() => setMaisEstoqueAberto(false)}
          />
        )}

        <div className={telaCheia ? 'min-h-0 flex-1' : undefined}>
          {mountedTabs.has('calcular-orcamento') && (
            <Suspense fallback={<SkeletonForm />}>
              <div className={activeTab === 'calcular-orcamento' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabCalcular />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('planilha') && (
            <Suspense fallback={<SkeletonTable />}>
              <div className={activeTab === 'planilha' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabPlanilha data={focusedOrcamentos} loading={isLoading} error={isError} onRefetch={() => { void refetch() }} toast={toast} />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('agente-ia') && (
            <Suspense fallback={<SkeletonKPITable />}>
              <div className={activeTab === 'agente-ia' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabAgenteIA resetKey={tabVersions['agente-ia']} />
              </div>
            </Suspense>
          )}
          {/* canConversas de novo aqui: a URL direta já nasce em mountedTabs, antes de o perfil dizer se pode */}
          {mountedTabs.has('conversas') && canConversas && (
            <Suspense fallback={<SkeletonKPITable />}>
              <div className={activeTab === 'conversas' ? cn('h-full', tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabConversas voltarInicio={voltarInicio} />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('fechamento') && (
            <Suspense fallback={<SkeletonKPITable />}>
              <div className={activeTab === 'fechamento' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabFechamento />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('relatorios') && (
            <Suspense fallback={<SkeletonKPITable />}>
              <div className={activeTab === 'relatorios' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabRelatorios />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('analises') && (
            <Suspense fallback={<SkeletonCharts />}>
              <div className={activeTab === 'analises' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabAnalises data={focusedOrcamentos} isLoading={isLoading} error={isError} resetKey={tabVersions['analises']} focoResponsavel={focusResponsavel ?? undefined} />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('estoque') && canEstoque && (
            <Suspense fallback={<TabSkeleton />}>
              <div className={activeTab === 'estoque' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabEstoque toast={toast} resetKey={tabVersions['estoque']} subTab={estoqueSub} />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('precos') && canPrecos && (
            <Suspense fallback={<TabSkeleton />}>
              <div className={activeTab === 'precos' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabPrecos toast={toast} />
              </div>
            </Suspense>
          )}
          {mountedTabs.has('usuarios') && profile && (
            <Suspense fallback={<TabSkeleton />}>
              <div className={activeTab === 'usuarios' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <div key={usuariosSub} className={adminSubDir === 'right' ? 'tab-active-right' : 'tab-active-left'}>
                  {isAdmin && usuariosSub === 'usuarios'   && <PainelAdmin toast={toast} />}
                  {isAdmin && usuariosSub === 'permissoes' && <PermissoesView toast={toast} />}
                  {usuariosSub === 'minha-conta' && (
                    <EditProfileModal key={profile.id} variant="pagina" mode="self" targetProfile={profile} onClose={() => {}} toast={toast} />
                  )}
                </div>
              </div>
            </Suspense>
          )}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={closePalette} orcamentos={orcamentos} />

      <Toaster toasts={toasts} onDismiss={dismiss} />

      <AICopilot open={copilotOpen} onClose={() => setCopilotOpen(false)} responsavel={focusResponsavel} />
      <PresentationMode open={presentationOpen} onClose={() => setPresentationOpen(false)} data={focusedOrcamentos} />
    </div>
    </>
  )
}
