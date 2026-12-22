import { useEffect, useState, useRef, Suspense, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { lazyComRecarga } from '@/lib/lazyComRecarga'
import { useNavigate, useLocation } from 'react-router-dom'
import { Bot, Calculator, Wallet, Sun, Moon, LogOut, ShieldCheck, BarChart2, ClipboardList, Package, Volume2, VolumeX, Sparkles, Tv2, Users, UserRound, X, PackagePlus, Truck, AlertTriangle, CircleDollarSign, Scissors, Store, MessagesSquare } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTheme } from '@/hooks/useTheme'
import { useOrcamentos } from '@/hooks/useOrcamentos'
import { useAgenteIARealtime } from '@/hooks/useAgenteIA'
import { useConversasAoVivo } from '@/hooks/useConversas'
import { useProfile, usePendingCount } from '@/hooks/useProfile'
import { gruposDaBarra, subDoCaminho } from '@/lib/estoque/abas'
import GavetaMaisEstoque, { BotaoMaisEstoque } from '@/components/estoque/GavetaMaisEstoque'
import { useToast } from '@/hooks/useToast'
import { useCommandPalette } from '@/hooks/useCommandPalette'
import Toaster from '@/components/ui/Toaster'
import CommandPalette from '@/components/shared/CommandPalette'
import CabecalhoArea, { FaixaArea, MolduraArea } from '@/components/shared/CabecalhoArea'
import AvatarInitials from '@/components/shared/AvatarInitials'
import SkeletonCard from '@/components/shared/SkeletonCard'
import TopLoadingBar from '@/components/shared/TopLoadingBar'
import { cn } from '@/lib/utils'
import { comTransicao } from '@/lib/viewTransition'
import { ADMIN_EMAIL, ESTOQUE_EMAIL, MODO_TV_ATIVO } from '@/lib/constants'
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

// Relatórios: a página única que juntou "Por canal" e "Análises" (12/2026)
const TabRelatorios   = lazyComRecarga(() => import('@/components/tabs/TabRelatorios'))
const TabFechamento   = lazyComRecarga(() => import('@/components/tabs/TabFechamento'))
// o WhatsApp da loja atendido pelo dash (lista, conversa e detalhes do lead)
const TabConversas    = lazyComRecarga(() => import('@/components/tabs/TabConversas'))
const TabEstoque      = lazyComRecarga(() => import('@/components/tabs/TabEstoque'))
const PainelAdmin     = lazyComRecarga(() => import('@/components/admin/PainelAdmin'))
const PermissoesView  = lazyComRecarga(() => import('@/components/admin/PermissoesView'))
// Minha conta = a ficha do EditProfileModal embutida na área Usuários
const EditProfileModal = lazyComRecarga(() => import('@/components/profile/EditProfileModal'))
const TabPrecos       = lazyComRecarga(() => import('@/components/admin/TabPrecos'))

const VALID_TABS = ['calcular-orcamento', 'planilha', 'agente-ia', 'usuarios', 'estoque', 'relatorios', 'precos', 'fechamento', 'conversas']
const DEFAULT_TAB = 'calcular-orcamento'

// Botões de ícone do topo: todos do mesmo tamanho, no recorte do bandô (escuro nos dois temas)
const BOTAO_TOPO = 'inline-flex h-8 w-8 max-[419px]:w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
const BOTAO_TOPO_INATIVO = 'text-white/70 hover:bg-white/10 hover:text-white'
const BOTAO_TOPO_ATIVO = 'bg-white/15 text-[hsl(28_90%_66%)]'
const GRUPO_TOPO = 'flex items-center gap-0.5 rounded-xl border border-white/10 bg-black/20 p-0.5 sm:p-1'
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
        'lamina-aba !text-primary',
        active && '!translate-y-0',
      )}
    >
      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span><span className="max-sm:sr-only">Perguntar à </span>IA</span>
    </button>
  )
}

/** Nome, ícone e frase de cada área, como aparecem no cabeçalho das telas internas. */
const AREAS: Record<string, { titulo: string; descricao: string; icone: typeof Package }> = {
  orcamento:   { titulo: 'Orçamento',        icone: Calculator,       descricao: 'Calcular e acompanhar os pedidos' },
  estoque:     { titulo: 'Estoque',          icone: Package,          descricao: 'Sobras, materiais e compras' },
  usuarios:    { titulo: 'Usuários',         icone: Users,            descricao: 'Quem entra e o que cada um vê' },
  conta:       { titulo: 'Minha conta',      icone: UserRound,        descricao: 'Seus dados de acesso' },
  fechamento:  { titulo: 'Semanário',        icone: Wallet,           descricao: 'Vendas efetivadas, o que vai para a parceira e o que sobra para a loja' },
  relatorios:  { titulo: 'Relatórios',       icone: BarChart2,        descricao: 'Vendas, conversas e produtos do período' },
  'agente-ia': { titulo: 'Agente IA',        icone: Bot,              descricao: 'Os leads do WhatsApp e o que a IA fez com eles' },
  precos:      { titulo: 'Tabela de Preços', icone: CircleDollarSign, descricao: 'A fonte central dos orçamentos' },
  conversas:   { titulo: 'Conversas',        icone: MessagesSquare,   descricao: 'O WhatsApp da loja' },
}

// Sub-abas: lâminas que pendem do bandô (`.lamina-aba`). O trilho corta em cima, então a
// lâmina apagada fica meio recolhida e a ativa desce inteira. pb = espaço da sombra.
const TRILHO = 'relative -mx-1 flex min-w-0 items-start gap-1.5 overflow-x-auto overflow-y-hidden px-1 pb-3 scrollbar-none'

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
  const prevAdminSubRef = useRef('usuarios')
  const tabBarRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<HTMLDivElement>(null)

  const uiSound = useUiSound()

  const [mountedTabs, setMountedTabs] = useState<Set<string>>(() => {
    const raw = window.location.pathname.replace(/^\//, '') || DEFAULT_TAB
    const initial = (raw === 'estoque' || raw.startsWith('estoque/')) ? 'estoque'
      : (raw === 'usuarios' || raw.startsWith('usuarios/')) ? 'usuarios'
      : raw.startsWith('orcamentos/') ? (raw.split('/')[1] || DEFAULT_TAB)
      : raw === 'analises' ? 'relatorios'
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
    // `/analises` era a sub-aba irmã de "Por canal"; as duas viraram a página única de Relatórios
    : rawPath === 'analises' ? 'relatorios'
    : (rawPath || DEFAULT_TAB)
  const ORCAMENTO_TABS = ['calcular-orcamento', 'planilha']
  // Enquanto o perfil carrega, não redireciona — evita flash para quem abre uma área direto pela URL
  const activeTab = VALID_TABS.includes(tabFromUrl)
    && (tabFromUrl !== 'precos' || canPrecos || profileLoading)
    && (tabFromUrl !== 'estoque' || canEstoque || profileLoading)
    && (tabFromUrl !== 'agente-ia' || canAgenteIA || profileLoading)
    && (tabFromUrl !== 'fechamento' || canFechamento || profileLoading)
    && (tabFromUrl !== 'conversas' || canConversas || profileLoading)
    && (tabFromUrl !== 'relatorios' || canOrcamento || canFechamento || profileLoading)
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
      : activeTab === 'relatorios' ? 'relatorios'
      : isOrcamentoArea ? 'orcamento' : null
    if (area) {
      try { sessionStorage.setItem('sombrear-vt-icone', area) } catch { /* voa sem aviso */ }
      flushSync(() => setVtVolta(true))
    }
    comTransicao(() => navigate('/'))
  }

  function handleTabChange(id: string) {
    setTabDir('right')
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
      if (MODO_TV_ATIVO && (e.key === 'p' || e.key === 'P')) {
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
    // a antiga sub-aba Análises agora é a página única de Relatórios
    if (rawPath === 'analises') navigate(`/relatorios${location.search}`, { replace: true })
    // a antiga área Admin virou Usuários (/admin/permissoes → /usuarios/permissoes)
    else if (rawPath === 'admin' || rawPath.startsWith('admin/'))
      navigate(`/usuarios${rawPath.slice('admin'.length)}${location.search}`, { replace: true })
    if (rawPath === 'orcamentos/simulador' || rawPath === 'simulador')
      navigate('/orcamentos/calcular-orcamento?modo=na-hora', { replace: true })
    // as rotas abaixo dependem de quem é o usuário: espera o perfil
    if (profileLoading) return
    if (rawPath === 'orcamentos/orcamentos')
      navigate(canOrcamento || canFechamento ? '/relatorios' : '/orcamentos/planilha', { replace: true })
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
        import('@/components/tabs/TabRelatorios')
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


  // Celular: o trilho das sub-abas rola de lado; a ativa nunca fica escondida
  useEffect(() => {
    const bar = tabBarRef.current
    if (!bar) return
    requestAnimationFrame(() => {
      if (bar.scrollWidth <= bar.clientWidth) return
      bar.querySelector('[data-ativa="true"]')?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    })
  }, [activeTab, estoqueSub, isEstoquePath, usuariosSub, isUsuariosPath, isAdmin])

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
  // a área que o cabeçalho mostra; URL desconhecida ou sem permissão cai no Calcular
  const areaId = isEstoqueArea ? 'estoque'
    : isUsuariosPath ? (isAdmin ? 'usuarios' : 'conta')
    : ORCAMENTO_TABS.includes(activeTab) ? 'orcamento' : activeTab
  const area = AREAS[areaId] ?? AREAS.orcamento
  const temSubAbas = isEstoqueArea || isUsuariosArea || (areaId === 'orcamento' && (canOrcamento || profileLoading))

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
      <div className="superficie superficie-trilho overflow-hidden">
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
        <div className="superficie superficie-trilho overflow-hidden">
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
          <div className="superficie p-4 h-64 skeleton-shimmer" />
          <div className="superficie p-4 h-64 skeleton-shimmer" />
        </div>
        <div className="superficie p-4 h-48 skeleton-shimmer" />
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

    {/* sem bg aqui: o fundo é o do body, e a luz (z negativo) fica entre os dois */}
    <div className={cn('relative', telaCheia ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh')}>
      {!telaCheia && <div className="luz-interna" aria-hidden="true" />}

      {/* Header */}
      <header className="bando sticky top-0 z-50">
        <div className="relative mx-auto flex min-h-[3.75rem] max-w-[1600px] items-center justify-between gap-2 px-4 py-2 md:px-6">
          <CabecalhoArea icone={area.icone} titulo={area.titulo} aoVoltar={voltarInicio}
            estiloIcone={vtStyle(vtVolta || vtIcone === areaId || (areaId === 'conta' && vtIcone === 'usuarios'))} />

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">

            {/* ── Quem está online ── */}
            {others.length > 0 && (
              <div className="hidden sm:flex items-center relative group/presence">
                {others.slice(0, 3).map((u, idx) => (
                  <div key={u.id} className="relative ring-2 ring-emerald-400 rounded-full" style={{ marginLeft: idx === 0 ? 0 : '-6px', zIndex: 3 - idx }}>
                    <AvatarInitials name={u.name} size="sm" />
                    <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-background animate-pulse" />
                  </div>
                ))}
                {others.length > 3 && (
                  <span className="ml-0.5 text-[10px] font-semibold text-white/70">+{others.length - 3}</span>
                )}
                {/* Hover card */}
                <div className="absolute top-full right-0 mt-2 z-50 hidden group-hover/presence:flex flex-col gap-1.5 min-w-[200px] superficie text-foreground p-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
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

            {/* ── Ferramentas — Foco, Modo TV (desligado), Copilot, Som, Tema ── */}
            <div className={GRUPO_TOPO}>
            {/* no celular o painel se centraliza na tela (âncora = header); do sm pra cima, no botão */}
            <div ref={focusRef} className="flex sm:relative">
              <MagneticBtn
                onClick={() => setFocusOpen(v => !v)}
                className={cn(
                  BOTAO_TOPO,
                  focusResponsavel || focusOpen ? BOTAO_TOPO_ATIVO : BOTAO_TOPO_INATIVO
                )}
                title="Modo Foco (F)"
                aria-label="Modo Foco"
                aria-expanded={focusOpen}
              >
                <Users className="h-4 w-4" />
              </MagneticBtn>
              {focusOpen && responsaveisUnicos.length > 0 && (
                // quem centraliza é este wrapper: a animação de entrada usa transform e anularia o -translate-x-1/2
                <div className="absolute inset-x-4 top-full z-50 mt-1 flex justify-center sm:inset-x-auto sm:left-1/2 sm:mt-2.5 sm:-translate-x-1/2">
                <div className="max-h-[70vh] w-max min-w-[15rem] max-w-full overflow-y-auto superficie p-1.5 text-foreground animate-in fade-in slide-in-from-top-1 duration-150 sm:max-w-[22rem]">
                  <p className="mb-1 border-b border-border px-3 pb-2 pt-1 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Focar em</p>
                  {responsaveisUnicos.map(nome => (
                    <button
                      key={nome}
                      onClick={() => setFocus(focusResponsavel === nome ? null : nome)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                        focusResponsavel === nome && 'text-primary font-semibold bg-primary/5'
                      )}
                    >
                      <AvatarInitials name={nome} size="sm" />
                      <span className="min-w-0 truncate">{nome}</span>
                      {focusResponsavel === nome && <span className="ml-auto pl-2 text-[11px] text-primary">ativo</span>}
                    </button>
                  ))}
                  {focusResponsavel && (
                    <button
                      onClick={() => setFocus(null)}
                      className="mt-1 flex w-full items-center justify-center gap-2 border-t border-border px-3 pb-1 pt-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <X className="h-3 w-3" />Sair do modo foco
                    </button>
                  )}
                </div>
                </div>
              )}
            </div>

            {MODO_TV_ATIVO && (
            <MagneticBtn
              onClick={() => setPresentationOpen(true)}
              className={cn(BOTAO_TOPO, BOTAO_TOPO_INATIVO, 'hidden sm:inline-flex')}
              aria-label="Modo Apresentação"
              title="Modo Apresentação (P)"
            >
              <Tv2 className="h-4 w-4" />
            </MagneticBtn>
            )}

            <MagneticBtn
              onClick={() => setCopilotOpen(v => !v)}
              className={cn(
                BOTAO_TOPO,
                copilotOpen ? BOTAO_TOPO_ATIVO : BOTAO_TOPO_INATIVO
              )}
              aria-label="Copilot IA"
              title="Copilot Sombrear (IA)"
            >
              <Sparkles className="h-4 w-4" />
            </MagneticBtn>

            <MagneticBtn
              onClick={uiSound.toggle}
              className={cn(BOTAO_TOPO, BOTAO_TOPO_INATIVO, 'hidden sm:inline-flex')}
              aria-label={uiSound.enabled ? 'Desativar sons' : 'Ativar sons'}
              title={uiSound.enabled ? 'Sons ativos' : 'Sons desativados'}
            >
              {uiSound.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </MagneticBtn>

            <MagneticBtn
              onClick={handleThemeToggle}
              className={cn(BOTAO_TOPO, BOTAO_TOPO_INATIVO)}
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </MagneticBtn>

            </div>

            {/* ── Usuário — Admin badge, Avatar, Sair ── */}
            <div className={GRUPO_TOPO}>
            {isAdmin && pendingCount > 0 && (
              <button
                onClick={() => handleTabChange('usuarios')}
                className={cn(BOTAO_TOPO, BOTAO_TOPO_INATIVO, 'relative')}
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
                className="group flex h-8 min-w-8 max-[419px]:min-w-7 items-center justify-center gap-2 rounded-lg md:pl-1 md:pr-2.5 hover:bg-white/10 transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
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
                <span className="hidden md:inline max-w-[9rem] truncate text-sm font-medium text-white/80 group-hover:text-white">
                  {nomeCurto(profile)}
                </span>
              </button>
            )}

            <MagneticBtn
              onClick={() => supabase.auth.signOut()}
              className={cn(BOTAO_TOPO, BOTAO_TOPO_INATIVO)}
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </MagneticBtn>
            </div>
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

      <main className={telaCheia ? 'flex min-h-0 w-full flex-1 flex-col' : 'mx-auto max-w-[1600px] px-4 pb-4 md:px-6 md:pb-6'}>
        <MolduraArea area={activeTab}>{refAcoes => (<>
        {/* Conversas ocupa a janela inteira: ali o bandô basta */}
        {!telaCheia && (
        <FaixaArea descricao={area.descricao} refAcoes={refAcoes}>
          {temSubAbas && (
          <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <div ref={tabBarRef} className={TRILHO}>
          {/* Estoque: os dois grupos numa linha só, com o nome do grupo na frente */}
          {isEstoqueArea && ESTOQUE_GRUPOS.map((g, gi) => (
            <div key={g.grupo} className={cn('flex shrink-0 items-start gap-1.5', gi > 0 && 'ml-3')}>
              <span className="whitespace-nowrap pr-1 pt-3.5 text-[11px] font-semibold leading-none text-muted-foreground max-xl:hidden">{g.grupo}</span>
              <div className="flex gap-1.5">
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
                      aria-current={estoqueSub === id ? 'page' : undefined}
                      data-ativa={estoqueSub === id} className="lamina-aba"
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {isEstoqueArea && (
            <div className="ml-3 shrink-0">
              <BotaoMaisEstoque
                sub={estoqueSub}
                aberto={maisEstoqueAberto}
                onClick={() => { uiSound.play('tab'); setMaisEstoqueAberto(a => !a) }}
                onMouseDown={handleTabRipple}
              />
            </div>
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
              aria-current={usuariosSub === id ? 'page' : undefined}
              data-ativa={usuariosSub === id} className="lamina-aba"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
            </button>
          ))}
          {/* ORÇAMENTO SUBTABS (também o destino de URL desconhecida, que cai no Calcular) */}
          {areaId === 'orcamento' && ORCAMENTO_SUBTABS.map(({ id, label, icon: Icon, badge }) => (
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
              aria-current={activeTab === id ? 'page' : undefined}
              data-ativa={activeTab === id} className="lamina-aba"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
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
          </div>
          {isEstoqueArea && isAIEstoqueEnabled() && (
            <ChatIATabBtn onMouseDown={handleTabRipple} />
          )}
          {areaId === 'orcamento' && (
            <AskIATabBtn
              onMouseDown={handleTabRipple}
              onClick={() => setCopilotOpen(v => !v)}
              active={copilotOpen}
            />
          )}
          </div>
          )}
        </FaixaArea>
        )}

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
                <TabConversas />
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
            <Suspense fallback={<SkeletonCharts />}>
              <div className={activeTab === 'relatorios' ? (tabDir === 'right' ? 'tab-active-right' : 'tab-active-left') : 'tab-hidden'}>
                <TabRelatorios data={focusedOrcamentos} isLoading={isLoading} error={isError} resetKey={tabVersions['relatorios']} focoResponsavel={focusResponsavel ?? undefined} />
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
        </>)}</MolduraArea>
      </main>

      <CommandPalette open={paletteOpen} onClose={closePalette} orcamentos={orcamentos} />

      <Toaster toasts={toasts} onDismiss={dismiss} />

      <AICopilot open={copilotOpen} onClose={() => setCopilotOpen(false)} responsavel={focusResponsavel} />
      {MODO_TV_ATIVO && <PresentationMode open={presentationOpen} onClose={() => setPresentationOpen(false)} data={focusedOrcamentos} />}
    </div>
    </>
  )
}
