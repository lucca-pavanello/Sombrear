import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldCheck, UserCircle, Users, type LucideIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useProfile, usePendingCount } from '@/hooks/useProfile'
import AvatarInitials from '@/components/shared/AvatarInitials'
import { ADMIN_EMAIL } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface MenuPerfilProps {
  /** Abre o modal "Meu perfil" (o modal continua morando em quem usa o menu). */
  aoAbrirPerfil: () => void
  /** 'sm' no cabeçalho do dash, 'md' no canto da Home. */
  tamanho?: 'sm' | 'md'
}

const LARGURA = 272
const MARGEM = 8   // distância mínima das bordas da janela
const FOLGA = 8    // distância entre o avatar e o menu

type Posicao = { top: number; left: number; paraCima: boolean }

function ItemMenu({ icon: Icon, titulo, subtitulo, onClick, contagem, destrutivo }: {
  icon: LucideIcon
  titulo: string
  subtitulo?: string
  onClick: () => void
  contagem?: number
  destrutivo?: boolean
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        'group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none transition-colors duration-150',
        destrutivo
          ? 'text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10'
          : 'text-foreground hover:bg-muted focus-visible:bg-muted',
      )}
    >
      <Icon
        className={cn(
          'h-4 w-4 shrink-0 transition-colors duration-150',
          destrutivo ? 'text-destructive' : 'text-muted-foreground group-hover:text-primary group-focus-visible:text-primary',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium leading-5">{titulo}</span>
        {subtitulo && (
          <span className="block truncate text-xs leading-4 text-muted-foreground">{subtitulo}</span>
        )}
      </span>
      {contagem !== undefined && contagem > 0 && (
        <span
          className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary"
          aria-label={`${contagem} ${contagem === 1 ? 'pendente' : 'pendentes'}`}
        >
          {contagem}
        </span>
      )}
    </button>
  )
}

export default function MenuPerfil({ aoAbrirPerfil, tamanho = 'sm' }: MenuPerfilProps) {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { data: pendingCount = 0 } = usePendingCount()

  const [aberto, setAberto] = useState(false)
  const [visivel, setVisivel] = useState(false) // dispara a transição de entrada
  const [pos, setPos] = useState<Posicao | null>(null)
  const gatilhoRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const isAdmin = profile?.email === ADMIN_EMAIL || profile?.is_admin === true
  const pendentes = isAdmin ? pendingCount : 0

  const fechar = useCallback((devolverFoco = true) => {
    setAberto(false)
    setVisivel(false)
    setPos(null)
    if (devolverFoco) gatilhoRef.current?.focus()
  }, [])

  const posicionar = useCallback(() => {
    const gatilho = gatilhoRef.current
    const menu = menuRef.current
    if (!gatilho || !menu) return
    const r = gatilho.getBoundingClientRect()
    const altura = menu.offsetHeight
    const cabeEmbaixo = r.bottom + FOLGA + altura <= window.innerHeight - MARGEM
    const cabeEmCima = r.top - FOLGA - altura >= MARGEM
    const paraCima = !cabeEmbaixo && cabeEmCima
    const top = paraCima ? r.top - FOLGA - altura : r.bottom + FOLGA
    const left = Math.max(MARGEM, Math.min(r.right - LARGURA, window.innerWidth - LARGURA - MARGEM))
    setPos({ top, left, paraCima })
  }, [])

  // Mede antes de pintar; o menu fica invisível até ter posição
  useLayoutEffect(() => {
    if (aberto) posicionar()
  }, [aberto, isAdmin, posicionar])

  useEffect(() => {
    if (!aberto) return
    const raf = requestAnimationFrame(() => {
      setVisivel(true)
      itens()[0]?.focus()
    })
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node
      if (menuRef.current?.contains(alvo) || gatilhoRef.current?.contains(alvo)) return
      fechar(false)
    }
    window.addEventListener('resize', posicionar)
    window.addEventListener('scroll', posicionar, true)
    document.addEventListener('mousedown', aoClicarFora)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', posicionar)
      window.removeEventListener('scroll', posicionar, true)
      document.removeEventListener('mousedown', aoClicarFora)
    }
  }, [aberto, fechar, posicionar])

  function itens(): HTMLElement[] {
    return Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
  }

  function aoTeclarNoMenu(e: React.KeyboardEvent) {
    const lista = itens()
    const atual = lista.indexOf(document.activeElement as HTMLElement)
    let proximo = -1
    if (e.key === 'ArrowDown') proximo = (atual + 1) % lista.length
    else if (e.key === 'ArrowUp') proximo = (atual - 1 + lista.length) % lista.length
    else if (e.key === 'Home') proximo = 0
    else if (e.key === 'End') proximo = lista.length - 1
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return }
    else if (e.key === 'Tab') { fechar(false); return }
    if (proximo >= 0) {
      e.preventDefault()
      lista[proximo]?.focus()
    }
  }

  function aoTeclarNoGatilho(e: React.KeyboardEvent) {
    if (!aberto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setAberto(true)
    } else if (aberto && e.key === 'Escape') {
      e.preventDefault()
      fechar()
    }
  }

  function escolher(acao: () => void) {
    fechar(false)
    acao()
  }

  if (!profile) return null

  const nome = profile.full_name?.trim() || profile.email

  return (
    <>
      <button
        ref={gatilhoRef}
        type="button"
        onClick={() => (aberto ? fechar() : setAberto(true))}
        onKeyDown={aoTeclarNoGatilho}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? menuId : undefined}
        aria-label={pendentes > 0
          ? `Menu da conta, ${pendentes} ${pendentes === 1 ? 'aprovação pendente' : 'aprovações pendentes'}`
          : 'Menu da conta'}
        title="Minha conta"
        className={cn(
          'relative inline-flex rounded-full transition-all duration-150 active:scale-95',
          'hover:ring-2 hover:ring-primary/60 hover:ring-offset-2 hover:ring-offset-background',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          aberto && 'ring-2 ring-primary/60 ring-offset-2 ring-offset-background',
        )}
      >
        <AvatarInitials name={nome} size={tamanho} />
        {isAdmin && (
          <span className={cn(
            'absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-primary ring-1 ring-background',
            tamanho === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5',
          )}>
            <ShieldCheck className={cn('text-white', tamanho === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2')} />
          </span>
        )}
        {pendentes > 0 && (
          <span
            aria-hidden
            className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-background"
          >
            {pendentes > 9 ? '9+' : pendentes}
          </span>
        )}
      </button>

      {aberto && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Menu da conta"
          onKeyDown={aoTeclarNoMenu}
          style={{
            position: 'fixed',
            top: pos?.top ?? 0,
            left: pos?.left ?? 0,
            width: LARGURA,
            zIndex: 9999,
            visibility: pos ? 'visible' : 'hidden',
            transformOrigin: pos?.paraCima ? 'bottom right' : 'top right',
          }}
          className={cn(
            'rounded-xl border border-border bg-card p-1.5 text-foreground shadow-elevated',
            'transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none',
            visivel ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
          )}
        >
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <AvatarInitials name={nome} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-5 text-foreground">{nome}</p>
              <p className="truncate text-xs leading-4 text-muted-foreground">
                {isAdmin ? 'Administrador' : profile.email}
              </p>
            </div>
          </div>

          <div role="separator" className="-mx-1.5 my-1.5 h-px bg-border" />

          <ItemMenu
            icon={UserCircle}
            titulo="Meu perfil"
            subtitulo="Nome, foto e senha"
            onClick={() => escolher(aoAbrirPerfil)}
          />

          {isAdmin && (
            <>
              <div role="separator" className="-mx-1.5 my-1.5 h-px bg-border" />
              <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Administração
              </p>
              <ItemMenu
                icon={Users}
                titulo="Usuários"
                subtitulo="Aprovar acessos e editar contas"
                contagem={pendentes}
                onClick={() => escolher(() => navigate('/admin/usuarios'))}
              />
              <ItemMenu
                icon={ShieldCheck}
                titulo="Permissões"
                subtitulo="O que cada pessoa vê"
                onClick={() => escolher(() => navigate('/admin/permissoes'))}
              />
            </>
          )}

          <div role="separator" className="-mx-1.5 my-1.5 h-px bg-border" />

          <ItemMenu
            icon={LogOut}
            titulo="Sair da conta"
            destrutivo
            onClick={() => escolher(() => { void supabase.auth.signOut() })}
          />
        </div>,
        document.body,
      )}
    </>
  )
}
