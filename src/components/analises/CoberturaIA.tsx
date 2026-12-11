/**
 * Quanto das conversas a IA já leu — e o botão para ler o resto, aqui mesmo.
 *
 * Por que isto existe: a leitura das conversas (`classificar-conversas`) só roda quando
 * alguém clica. Ela parou em 07/09/2026 e ninguém percebeu por quinze dias; nesse tempo
 * "O que trava a venda" mostrava "nenhuma objeção nova", que se lê como "está tudo bem"
 * quando o certo era "ninguém leu".
 *
 * 12/2026: deixou de ser um cartão próprio e virou uma linha no cabeçalho da seção que
 * depende dela ("93 de 94 lidas · Ler as 1 agora"). O atraso continua avisando em âmbar,
 * e o resultado da leitura aparece ao lado do botão.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import type { CoberturaIA as Cobertura } from '@/lib/analises'
import { classificarPendentes } from '@/lib/analises/classificar'
import { formatDate, cn } from '@/lib/utils'

export default function CoberturaIA({ cobertura }: { cobertura: Cobertura }) {
  const qc = useQueryClient()
  const [lendo, setLendo] = useState(false)
  const [feitas, setFeitas] = useState(0)
  const [recado, setRecado] = useState<string | null>(null)

  // dois dias parada já significa que a conversa de ontem não entrou na conta
  const atrasada = (cobertura.diasParado ?? 0) >= 2 && cobertura.pendentes > 0
  if (cobertura.conversas === 0) return null

  async function ler() {
    if (lendo) return
    setLendo(true); setFeitas(0); setRecado(null)
    try {
      const r = await classificarPendentes(qc, setFeitas)
      setRecado(
        r.total === 0
          ? (r.mensagem ?? 'Nada novo pra ler.')
          : `${r.total} lida${r.total > 1 ? 's' : ''}.` + (r.restantes ? ` Faltam ${r.restantes}.` : ''),
      )
    } catch (err) {
      setRecado(err instanceof Error ? err.message : 'Não consegui ler agora.')
    } finally {
      setLendo(false)
    }
  }

  const titulo = cobertura.pendentes === 0
    ? 'Tudo lido — as contagens cobrem todas as conversas do período.'
    : `${cobertura.pendentes} conversas ainda fora das contagens.`
      + (atrasada ? ` A leitura está parada há ${cobertura.diasParado} dias.` : '')
      + (cobertura.ultimaEm ? ` Última leitura em ${formatDate(cobertura.ultimaEm)}.` : '')

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px] tabular-nums">
      <span title={titulo}
        className={cn(atrasada ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
        {cobertura.analisadas} de {cobertura.conversas} lidas
        {atrasada && ` · parada há ${cobertura.diasParado} dias`}
      </span>
      {cobertura.pendentes > 0 && (
        <button
          type="button"
          onClick={ler}
          disabled={lendo}
          className={cn(
            'inline-flex items-center gap-1 rounded-md font-semibold transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
            'disabled:cursor-not-allowed disabled:opacity-60',
            atrasada
              ? 'text-amber-700 hover:text-amber-800 dark:text-amber-400'
              : 'text-primary hover:text-primary/80',
          )}
        >
          <RefreshCw className={cn('h-3 w-3', lendo && 'animate-spin')} aria-hidden="true" />
          {lendo
            ? (feitas > 0 ? `Lendo… ${feitas} prontas` : 'Lendo…')
            : `Ler as ${cobertura.pendentes} agora`}
        </button>
      )}
      {recado && <span className="text-foreground/70" role="status">{recado}</span>}
    </span>
  )
}
