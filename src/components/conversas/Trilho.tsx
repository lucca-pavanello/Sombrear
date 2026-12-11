import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** quanto o mouse anda antes de virar arrasto (abaixo disso é clique na ficha) */
const LIMIAR_ARRASTO = 5

/**
 * Uma fileira de fichas que rola de lado, como o TrilhoPilulas da MIP. No toque, o dedo já
 * resolve; no computador, a roda do mouse (vertical vira horizontal), arrastar com o mouse e as
 * setas nas bordas, que só aparecem quando há mais fichas daquele lado. Antes a barra escondida
 * deixava ver só as duas primeiras.
 */
export default function Trilho({ children, rotulo, className }: { children: ReactNode; rotulo: string; className?: string }) {
  const trilho = useRef<HTMLDivElement>(null)
  const [lados, setLados] = useState({ esquerda: false, direita: false })
  const arrasto = useRef<{ x: number; inicio: number; moveu: boolean } | null>(null)

  const medir = useCallback(() => {
    const el = trilho.current
    if (!el) return
    const esquerda = el.scrollLeft > 1
    const direita = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setLados(l => (l.esquerda === esquerda && l.direita === direita ? l : { esquerda, direita }))
  }, [])

  useEffect(() => {
    const el = trilho.current
    if (!el) return
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    // a roda: só rouba o gesto quando dá para rolar de lado; senão a lista rola normal
    const roda = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      if (el.scrollWidth <= el.clientWidth) return
      const antes = el.scrollLeft
      el.scrollLeft += e.deltaY
      if (el.scrollLeft !== antes) e.preventDefault()
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => { ro.disconnect(); el.removeEventListener('wheel', roda) }
  }, [medir])

  const andar = (sentido: 1 | -1) => {
    const el = trilho.current
    if (el) el.scrollBy({ left: sentido * Math.max(120, el.clientWidth * 0.7), behavior: 'smooth' })
  }

  return (
    <div className={cn('relative', className)}>
      <div
        ref={trilho} role="group" aria-label={rotulo} onScroll={medir}
        className="flex overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          // o esmaecido só do lado que tem mais
          maskImage: `linear-gradient(to right, ${lados.esquerda ? 'transparent, black 28px' : 'black, black'}, ${lados.direita ? 'black calc(100% - 28px), transparent' : 'black, black'})`,
          WebkitMaskImage: `linear-gradient(to right, ${lados.esquerda ? 'transparent, black 28px' : 'black, black'}, ${lados.direita ? 'black calc(100% - 28px), transparent' : 'black, black'})`,
        }}
        onPointerDown={e => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return
          arrasto.current = { x: e.clientX, inicio: trilho.current?.scrollLeft ?? 0, moveu: false }
        }}
        onPointerMove={e => {
          const a = arrasto.current
          const el = trilho.current
          if (!a || !el) return
          const dx = e.clientX - a.x
          if (!a.moveu && Math.abs(dx) < LIMIAR_ARRASTO) return
          if (!a.moveu) { a.moveu = true; el.setPointerCapture(e.pointerId) }
          el.scrollLeft = a.inicio - dx
        }}
        onPointerUp={e => {
          const a = arrasto.current
          if (a?.moveu) trilho.current?.releasePointerCapture(e.pointerId)
          // deixa o flag até o click que vem logo depois do pointerup, para não filtrar ao soltar
          if (a?.moveu) setTimeout(() => { arrasto.current = null }, 0)
          else arrasto.current = null
        }}
        onPointerCancel={() => { arrasto.current = null }}
        onClickCapture={e => { if (arrasto.current?.moveu) { e.preventDefault(); e.stopPropagation() } }}
      >
        <div className="flex w-max items-center gap-1.5 px-3 py-0.5">{children}</div>
      </div>
      {lados.esquerda && <Seta lado="esquerda" onClick={() => andar(-1)} />}
      {lados.direita && <Seta lado="direita" onClick={() => andar(1)} />}
    </div>
  )
}

/** as setas: só com mouse (no toque o dedo rola, e o botão taparia a ficha da ponta) */
function Seta({ lado, onClick }: { lado: 'esquerda' | 'direita'; onClick: () => void }) {
  const Icone = lado === 'esquerda' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button" onClick={onClick} tabIndex={-1} aria-hidden="true"
      title={lado === 'esquerda' ? 'Ver as anteriores' : 'Ver mais'}
      className={cn(
        'absolute top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:text-foreground [@media(hover:hover)]:inline-flex',
        lado === 'esquerda' ? 'left-1' : 'right-1',
      )}
    >
      <Icone className="h-4 w-4" />
    </button>
  )
}
