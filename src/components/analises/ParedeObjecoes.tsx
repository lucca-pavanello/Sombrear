/**
 * O que trava a venda — por que o cliente não fecha.
 *
 * A Amanda etiqueta cada conversa com uma taxonomia fechada (`src/lib/insights/taxonomia.ts`)
 * e aqui só se conta. 12/2026 (Lucca): o mesmo ranking do Agente IA (`RankingEtiquetas`) —
 * barra relativa à maior, laranja forte → fraco pela posição, contagem à direita. O "o que
 * fazer" de cada objeção abre ao clicar na linha, em vez de ocupar a tela.
 *
 * Forma: lista ranqueada, nunca pizza. `objecao_tags` é multi-rótulo — uma conversa pode ter
 * três objeções — então as porcentagens não somam 100 (dito no ⓘ).
 */
import type { ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'
import type { CrmLead } from '@/hooks/useAgenteIA'
import type { LinhaObjecao } from '@/lib/analises'
import { MIN_PARA_PCT } from '@/lib/analises'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { RankingEtiquetas } from '@/components/agente/RankingEtiquetas'
import { SecaoAnalise } from './base'

export default function ParedeObjecoes({
  linhas, analisadas, naoCliente, rotuloComparacao, cobertura, conversas,
}: {
  linhas: LinhaObjecao[]
  analisadas: number
  naoCliente: number
  rotuloComparacao: string
  /** a linha "N de M lidas · Ler agora" — mora no cabeçalho desta seção */
  cobertura?: ReactNode
  /** as conversas lidas do período — abrem ao clicar numa objeção */
  conversas: CrmLead[]
}) {
  const base = `Base: ${analisadas} conversas de cliente já lidas pela IA`
    + (naoCliente > 0 ? ` (${naoCliente} fora da conta por não serem cliente — fornecedor, engano, conversa interna)` : '')
    + '. Uma conversa pode ter mais de uma objeção, então as porcentagens não somam 100.'
    + (analisadas < MIN_PARA_PCT ? ' Amostra pequena: os números aparecem em contagem, não em porcentagem.' : '')
    + (rotuloComparacao ? ` As setas comparam com o ${rotuloComparacao.replace(/^vs /, '')}.` : '')

  return (
    <SecaoAnalise
      icone={ShieldAlert}
      titulo="O que trava a venda"
      direita={
        <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          {cobertura}
          <span className="text-[11px] text-muted-foreground"><InfoTooltip label="" tip={base} /></span>
        </span>
      }
    >
      {linhas.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          {analisadas === 0
            ? 'A IA ainda não leu nenhuma conversa deste período.'
            : 'Nenhuma objeção nas conversas lidas deste período.'}
        </p>
      ) : (
        <RankingEtiquetas
          linhas={linhas.map((l) => ({
            id: l.objecao.id, rotulo: l.objecao.rotulo, cor: l.objecao.cor, dica: l.objecao.dica,
            n: l.n, pct: l.pct ?? (analisadas > 0 ? (l.n / analisadas) * 100 : 0),
            delta: rotuloComparacao ? l.delta : null,
          }))}
          conversasDe={(id) => conversas.filter((c) => (c.objecao_tags ?? []).includes(id))}
          fraseDe={(c) => c.ia_motivo}
          rotuloDelta=""
        />
      )}
    </SecaoAnalise>
  )
}
