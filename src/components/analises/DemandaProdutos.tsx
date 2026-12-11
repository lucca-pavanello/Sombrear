/**
 * Produtos — o que pedem × o que fecha.
 *
 * 12/2026 (Lucca): virou o mesmo ranking do Agente IA (`RankingEtiquetas`) — uma linha por
 * produto, a barra é a fatia das conversas (relativa à maior, forte → fraca pela posição)
 * e à direita "N conversas · R$ receita". Antes eram duas barras por produto (procura e
 * receita em participação), e a leitura pedia legenda e explicação.
 *
 * A ordem vem de `demandaVsReceita`: mais procurado primeiro, "Não identificado" no fim
 * (é ausência de dado, não uma família de produto).
 */
import { PackageSearch } from 'lucide-react'
import type { CrmLead } from '@/hooks/useAgenteIA'
import type { LinhaDemanda } from '@/lib/analises'
import { acharProduto } from '@/lib/produtos'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { RankingEtiquetas } from '@/components/agente/RankingEtiquetas'
import { formatCurrency } from '@/lib/utils'
import { SecaoAnalise } from './base'

export default function DemandaProdutos({
  linhas, totalConversas, totalReceita, conversas,
}: {
  linhas: LinhaDemanda[]
  totalConversas: number
  totalReceita: number
  /** as conversas lidas do período — abrem ao clicar num produto */
  conversas: CrmLead[]
}) {
  const uteis = linhas.filter((l) => l.conversas > 0 || l.receita > 0)
  const porId = new Map(uteis.map((l) => [l.id, l]))

  return (
    <SecaoAnalise
      icone={PackageSearch}
      titulo="O que pedem × o que fecha"
      direita={
        <span className="text-[11px] tabular-nums text-muted-foreground">
          <InfoTooltip
            label={`${formatCurrency(totalReceita)} fechados`}
            tip={`A barra é quantas das ${totalConversas} conversas lidas pediram cada produto; o valor em laranja é a receita fechada do produto no período. Clique num produto para ver as conversas. "Não identificado" é conversa em que a IA não reconheceu o produto, por isso fica no fim.`} />
        </span>
      }
    >
      {uteis.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          Sem produto identificado no período.
        </p>
      ) : (
        <RankingEtiquetas
          linhas={uteis.map((l) => ({
            id: l.id, rotulo: l.rotulo, cor: '', dica: '',
            n: l.conversas, pct: l.pctDemanda, delta: null,
          }))}
          conversasDe={(id) => conversas.filter((c) => acharProduto(c.produto_familia ?? c.modelo_interesse).id === id)}
          fraseDe={(c) => c.ia_motivo}
          rotuloDelta=""
          neutro={(id) => !porId.get(id)?.identificado}
          extra={(id) => {
            const r = porId.get(id)?.receita ?? 0
            return (
              <span className="w-28 whitespace-nowrap text-right text-sm tabular-nums">
                {r > 0
                  ? <span className="font-bold text-foreground">{formatCurrency(r)}</span>
                  : <span className="text-muted-foreground/40">—</span>}
              </span>
            )
          }}
        />
      )}
    </SecaoAnalise>
  )
}
