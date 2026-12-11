import { useState, type ReactNode } from 'react'
import { ArrowDownUp, ChevronRight, ExternalLink, Info, TrendingDown, TrendingUp } from 'lucide-react'
import type { CrmLead } from '@/hooks/useAgenteIA'
import { CHATWOOT_BASE_URL } from '@/lib/constants'
import { cn } from '@/lib/utils'

/**
 * Ranking de etiquetas com o detalhe que abre: as conversas daquela etiqueta, cada uma
 * com a frase da IA e o link do Chatwoot pra conferir se a etiqueta bate. Usado pelas
 * objeções (IA e equipe) e pelas falhas de atendimento da equipe.
 */

/** mesma regra de data da aba: vale a última mensagem, não a criação da linha */
export function dataAtividade(l: CrmLead): string {
  const ultima = l.timestamp_ultima_msg ? new Date(l.timestamp_ultima_msg).getTime() : NaN
  const criada = new Date(l.created_at).getTime()
  return Number.isFinite(ultima) && ultima > criada ? (l.timestamp_ultima_msg as string) : l.created_at
}

export function linkChatwoot(l: CrmLead): string | null {
  if (!l.id_conta_chatwoot || !l.id_conversa_chatwoot) return null
  return `${CHATWOOT_BASE_URL}/app/accounts/${l.id_conta_chatwoot}/conversations/${l.id_conversa_chatwoot}`
}

export function Delta({ pct, rotulo }: { pct: number | null; rotulo: string }) {
  if (pct === null || Math.abs(pct) < 1) return null
  const Icone = pct > 0 ? TrendingUp : TrendingDown
  // subir objeção ou falha é ruim, cair é bom — o oposto do delta de faturamento
  const cor = pct > 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'
  return (
    <span className={cn('flex shrink-0 items-center gap-0.5 text-[11px] font-medium tabular-nums', cor)}>
      <Icone className="h-3 w-3" aria-hidden="true" />
      {Math.abs(pct).toFixed(0)}% <span className="font-normal text-muted-foreground">{rotulo}</span>
    </span>
  )
}

export type LinhaRanking = {
  id: string
  rotulo: string
  cor: string
  dica: string
  n: number
  pct: number
  delta: number | null
}

/** quantas etiquetas e quantas conversas aparecem antes do "ver mais" */
const ETIQUETAS_VISIVEIS = 6
const CONVERSAS_VISIVEIS = 5
/** 11/12 (Lucca): "ver mais 10", nunca despejar as 61 de uma vez */
const CONVERSAS_POR_VEZ = 10

export function RankingEtiquetas({ linhas, conversasDe, fraseDe, rotuloDelta, extra, neutro }: {
  linhas: LinhaRanking[]
  /** algo a mais antes da contagem (ex.: a receita do produto, em Relatórios) */
  extra?: (id: string) => ReactNode
  /** linha que é ausência de dado ("Não identificado"): barra cinza e rótulo apagado */
  neutro?: (id: string) => boolean
  conversasDe: (id: string) => CrmLead[]
  /** a frase da IA sobre a conversa, mostrada no detalhe */
  fraseDe: (l: CrmLead) => string | null | undefined
  rotuloDelta: string
}) {
  const [aberta, setAberta] = useState<string | null>(null)
  const [todas, setTodas] = useState(false)
  const [qtdConversas, setQtdConversas] = useState(CONVERSAS_VISIVEIS)
  const [maisAntigas, setMaisAntigas] = useState(false)
  // 11/12 (Lucca): barra relativa à maior (a de cima enche), cor forte→fraca pela posição,
  // sem bolinha colorida — a cor não dizia nada e virava confete
  const maior = Math.max(1, ...linhas.map(l => l.n))
  const visiveis = todas ? linhas : linhas.slice(0, ETIQUETAS_VISIVEIS)
  const escondidas = linhas.length - visiveis.length

  return (
    <div className="divide-y divide-border/50">
      {visiveis.map(({ id, rotulo, dica, n, pct, delta }, i) => {
        const aberto = aberta === id
        const conversas = aberto
          ? [...conversasDe(id)].sort((a, b) => {
              const d = new Date(dataAtividade(b)).getTime() - new Date(dataAtividade(a)).getTime()
              return maisAntigas ? -d : d
            })
          : []
        const mostradas = conversas.slice(0, qtdConversas)
        const faltam = conversas.length - mostradas.length
        const intensidade = Math.max(0.3, 1 - i * 0.13)
        const cinza = neutro?.(id) ?? false
        return (
          <div key={id}>
            <button
              onClick={() => { setAberta(aberto ? null : id); setQtdConversas(CONVERSAS_VISIVEIS) }}
              aria-expanded={aberto}
              className={cn(
                'group grid w-full grid-cols-[minmax(0,15rem)_1fr_auto] items-center gap-4 rounded-md px-2 py-2.5 text-left transition-colors',
                'outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60',
                aberto && 'bg-muted/50',
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-transform', aberto && 'rotate-90')} aria-hidden="true" />
                <span className={cn('truncate text-sm font-medium', cinza && 'text-muted-foreground')}>{rotulo}</span>
              </span>
              <span className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
                <span
                  className={cn('block h-full rounded-full transition-all duration-500', cinza ? 'bg-muted-foreground/40' : 'bg-primary')}
                  style={{ width: `${Math.max((n / maior) * 100, 3)}%`, opacity: cinza ? undefined : intensidade }}
                />
              </span>
              <span className="flex items-center gap-3 justify-self-end">
                <Delta pct={delta} rotulo={rotuloDelta} />
                {extra?.(id)}
                <span className="w-24 whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                  {n} <span className="text-xs font-normal text-muted-foreground">· {pct.toFixed(0)}%</span>
                </span>
              </span>
            </button>

            {aberto && (
              <div className="mb-3 ml-4 mr-1 mt-1 space-y-2 border-l-2 border-primary/25 pl-3">
                <div className="flex items-center gap-3">
                  {dica && (
                    <p className="flex min-w-0 items-start gap-1.5 text-[11px] text-muted-foreground">
                      <Info className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />{dica}
                    </p>
                  )}
                  {conversas.length > 1 && (
                    <button
                      onClick={() => setMaisAntigas(v => !v)}
                      title="Trocar a ordem das conversas"
                      className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    >
                      <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
                      {maisAntigas ? 'Mais antigas primeiro' : 'Mais recentes primeiro'}
                    </button>
                  )}
                </div>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60">
                  {mostradas.map(l => {
                    const url = linkChatwoot(l)
                    const frase = fraseDe(l) || 'sem motivo registrado'
                    return (
                      <li key={l.id} className="group/c grid grid-cols-[2.75rem_minmax(0,9rem)_minmax(0,1fr)_1rem] items-center gap-3 px-3 py-2.5 odd:bg-muted/20 hover:bg-muted/50">
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {new Date(dataAtividade(l)).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                        </span>
                        <span className="truncate text-xs font-semibold capitalize" title={l.nome ?? undefined}>
                          {(l.nome || 'sem nome').toLowerCase()}
                        </span>
                        <span className="truncate text-xs text-muted-foreground" title={frase}>{frase}</span>
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Abrir a conversa no Chatwoot"
                            className="shrink-0 text-muted-foreground/50 transition-colors hover:text-primary group-hover/c:text-muted-foreground"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {conversas.length > CONVERSAS_VISIVEIS && (
                  <div className="flex items-center gap-4 text-xs font-medium">
                    {faltam > 0 && (
                      <button onClick={() => setQtdConversas(q => q + CONVERSAS_POR_VEZ)}
                        className="text-primary hover:underline">
                        Ver mais {Math.min(CONVERSAS_POR_VEZ, faltam)}
                      </button>
                    )}
                    <span className="text-muted-foreground">{mostradas.length} de {conversas.length}</span>
                    {mostradas.length > CONVERSAS_VISIVEIS && (
                      <button onClick={() => setQtdConversas(CONVERSAS_VISIVEIS)}
                        className="text-muted-foreground hover:text-foreground">
                        Mostrar menos
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
      {(escondidas > 0 || todas) && linhas.length > ETIQUETAS_VISIVEIS && (
        <button
          onClick={() => setTodas(v => !v)}
          className="w-full px-2 pt-2.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {todas ? 'Mostrar só as principais' : `Ver mais ${escondidas} (${linhas.slice(ETIQUETAS_VISIVEIS).reduce((a, l) => a + l.n, 0)} conversas)`}
        </button>
      )}
    </div>
  )
}
