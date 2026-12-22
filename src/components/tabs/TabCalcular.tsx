import { Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { lazyComRecarga } from '@/lib/lazyComRecarga'

const TabSimulador = lazyComRecarga(() => import('@/components/tabs/TabSimulador'))
const TabCotacao   = lazyComRecarga(() => import('@/components/tabs/TabCotacao'))

/**
 * Orçamentos › Calcular: uma tela principal, o orçamento completo (vários
 * ambientes, persiana e cortina, total ao vivo). O Preço na hora virou consulta:
 * abre por um link discreto, em `?modo=na-hora`, e não grava nada.
 *
 * Cada lado só monta quando é visitado e depois fica montado (escondido), para
 * não perder o que foi digitado ao ir consultar um preço e voltar.
 */

const link = 'inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

export default function TabCalcular() {
  const [searchParams, setSearchParams] = useSearchParams()
  const consulta = searchParams.get('modo') === 'na-hora'
  const [consultaVisitada, setConsultaVisitada] = useState(consulta)
  if (consulta && !consultaVisitada) setConsultaVisitada(true)

  function ir(paraConsulta: boolean) {
    setSearchParams(prev => {
      const p = new URLSearchParams(prev)
      if (paraConsulta) p.set('modo', 'na-hora')
      else p.delete('modo')
      return p
    }, { replace: true })
  }

  return (
    // texto dos selects à esquerda, na mesma linha dos campos digitados ao lado
    <div className="space-y-4 [&_[data-select-texto]]:text-left">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {consulta ? 'Preço na hora' : 'Novo orçamento'}
        </h2>
        {consulta ? (
          <button type="button" onClick={() => ir(false)} className={link}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />Voltar ao orçamento
          </button>
        ) : (
          <button type="button" onClick={() => ir(true)} className={link}>
            Só consultar preço<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {consultaVisitada && (
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted/40" />}>
          <div className={consulta ? undefined : 'tab-hidden'}>
            <TabSimulador soConsulta />
          </div>
        </Suspense>
      )}
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted/40" />}>
        <div className={consulta ? 'tab-hidden' : undefined}>
          <TabCotacao />
        </div>
      </Suspense>
    </div>
  )
}
