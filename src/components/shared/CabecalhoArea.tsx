import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, type LucideIcon } from 'lucide-react'

/**
 * A moldura das telas internas é uma persiana: o bandô (barra do topo) diz onde você está,
 * e dele pendem as sub-abas e os botões da tela. Tudo numa peça só, sem caixas soltas.
 */
interface Moldura { alvo: HTMLElement | null; area: string }
const Ctx = createContext<Moldura>({ alvo: null, area: '' })

export function MolduraArea({ area, children }: {
  /** id da aba aberta: só ela pode pôr botões no cabeçalho (as outras seguem montadas, escondidas) */
  area: string
  children: (refDoAlvo: (el: HTMLElement | null) => void) => ReactNode
}) {
  const [alvo, setAlvo] = useState<HTMLElement | null>(null)
  const valor = useMemo(() => ({ alvo, area }), [alvo, area])
  return <Ctx.Provider value={valor}>{children(setAlvo)}</Ctx.Provider>
}

/** Os controles principais de uma tela (período, nova venda, PDF…), desenhados no cabeçalho da área. */
export function AcoesDaArea({ area, children }: { area: string; children: ReactNode }) {
  const m = useContext(Ctx)
  return m.alvo && m.area === area ? createPortal(children, m.alvo) : null
}

/** Dentro do bandô: voltar ao início (o "S" da casa) e o nome da área aberta. */
export default function CabecalhoArea({ icone: Icone, titulo, aoVoltar, estiloIcone }: {
  icone: LucideIcon
  titulo: string
  aoVoltar: () => void
  /** viewTransitionName do ícone que viaja do card da Home */
  estiloIcone?: CSSProperties
}) {
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-4">
      <button type="button" onClick={aoVoltar} title="Voltar ao início" aria-label="Voltar ao início"
        className="group flex h-10 shrink-0 items-center gap-2 rounded-lg text-sm font-semibold text-white/75 transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:pr-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-gradient font-display text-base font-bold text-white shadow-brand">S</span>
        <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5 max-sm:hidden" aria-hidden="true" />
        <span className="hidden sm:inline">Início</span>
      </button>
      <span className="h-8 w-px shrink-0 bg-white/15 max-sm:hidden" aria-hidden="true" />
      <div className="flex min-w-0 items-center gap-2.5">
        <Icone className="h-6 w-6 shrink-0 text-[hsl(28_90%_62%)] max-sm:hidden" style={estiloIcone} aria-hidden="true" />
        <div className="min-w-0">
          <p className="hidden text-[11px] font-medium leading-none text-white/60 first-letter:uppercase tabular-nums sm:block">{hoje}</p>
          <h1 className="line-clamp-2 font-display text-[0.9rem] font-bold leading-[1.1] tracking-tight text-white sm:mt-1 sm:truncate sm:text-xl sm:leading-tight">{titulo}</h1>
        </div>
      </div>
    </div>
  )
}

/**
 * A faixa que pende do bandô: as sub-abas (lâminas) ou, em área sem sub-aba, a frase da área;
 * à direita, a régua com o que se faz na tela.
 */
export function FaixaArea({ descricao, refAcoes, children }: {
  descricao: string
  refAcoes: (el: HTMLElement | null) => void
  children?: ReactNode
}) {
  return (
    <div className="faixa-area mb-3 flex flex-col gap-x-6 gap-y-2 md:mb-4 lg:flex-row lg:items-start lg:justify-between">
      {children || <p className="min-w-0 truncate pt-3.5 text-sm text-foreground/65 max-lg:hidden">{descricao}</p>}
      {/* vazia some do layout: área sem botões não ganha uma régua à toa */}
      <div ref={refAcoes} className="regua-acoes flex min-w-0 flex-wrap items-center gap-2 p-2 empty:hidden lg:shrink-0 lg:justify-end" />
    </div>
  )
}
