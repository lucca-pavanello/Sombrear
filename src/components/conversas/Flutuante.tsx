import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

const MARGEM = 8 // distância mínima das bordas da janela
const FOLGA = 6  // entre o botão e o painel

/**
 * Painel que abre colado num botão (menu de filtros, etiquetar a conversa). Vai num portal com
 * posição fixa: a coluna da lista corta o que passa da borda. Esc e clique fora fecham; sem
 * espaço embaixo, abre para cima. Mesmo jeito do MenuPerfil.
 */
export default function Flutuante({ ancora, aberto, fechar, largura = 264, alinhar = 'fim', rotulo, className, children }: {
  ancora: RefObject<HTMLElement | null>
  aberto: boolean
  fechar: () => void
  largura?: number
  /** 'fim' = borda direita do painel na do botão */
  alinhar?: 'inicio' | 'fim'
  rotulo: string
  className?: string
  children: ReactNode
}) {
  const painel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null)

  const medir = useCallback(() => {
    const a = ancora.current?.getBoundingClientRect()
    if (!a) return
    const w = Math.min(largura, window.innerWidth - MARGEM * 2)
    const left = Math.min(Math.max(MARGEM, alinhar === 'fim' ? a.right - w : a.left), window.innerWidth - w - MARGEM)
    const embaixo = window.innerHeight - a.bottom - FOLGA - MARGEM
    const emCima = a.top - FOLGA - MARGEM
    const h = painel.current?.scrollHeight ?? 0
    if (embaixo >= Math.min(h, 320) || embaixo >= emCima) setPos({ top: a.bottom + FOLGA, left, maxH: embaixo })
    else setPos({ top: Math.max(MARGEM, a.top - FOLGA - Math.min(h, emCima)), left, maxH: emCima })
  }, [ancora, largura, alinhar])

  useLayoutEffect(() => { if (aberto) medir(); else setPos(null) }, [aberto, medir])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node
      if (!painel.current?.contains(alvo) && !ancora.current?.contains(alvo)) fechar()
    }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); ancora.current?.focus() } }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', tecla)
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
    }
  }, [aberto, fechar, medir, ancora])

  if (!aberto) return null
  return createPortal(
    <div
      ref={painel} role="dialog" aria-label={rotulo}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: Math.min(largura, window.innerWidth - MARGEM * 2), maxHeight: pos?.maxH }}
      className={cn(
        'fixed z-[80] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-foreground shadow-xl',
        'animate-in fade-in-0 zoom-in-95 duration-150',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  )
}
