/**
 * Canais — a tabela única de "de onde vem o cliente e quanto ele deixa".
 *
 * Juntou três blocos que se repetiam (12/2026): a tabela "De onde vêm" da antiga aba
 * Análises, a tabela por canal e a "Qualidade do lead por canal" da antiga "Por canal".
 * Os números vêm todos de `analiseDeCanal` (mesma base de leads em todas as colunas: data
 * da última atividade, sem o histórico importado); a barrinha de temperatura vem de
 * `temperaturaPorCanal`, com a mesma base.
 *
 * "Mês a mês" é a trajetória dos últimos seis meses e não segue o período — fica atrás do
 * seletor do cabeçalho, para a tabela principal não dividir atenção com ela.
 */
import { useState } from 'react'
import { Compass } from 'lucide-react'
import type { Canais as DadosCanais, LinhaCanal, TemperaturaCanal } from '@/lib/analises'
import type { MesAMes } from '@/lib/relatorios/porCanal'
import { acharOrigem, GOOGLE_SITE, SEM_ORIGEM, DivisaoGoogleSite } from '@/components/agente/SeloOrigem'
import { TEMPERATURAS } from '@/components/agente/SeloTemperatura'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import { tabela, segmentado } from '@/components/shared/estilos'
import { formatCurrency, cn } from '@/lib/utils'
import { SecaoAnalise, intensidadeDaPosicao } from './base'

const rotuloMes = (ym: string) => {
  const [a, m] = ym.split('-')
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  return `${nomes[Number(m) - 1] ?? m}/${a.slice(2)}`
}

const LEGENDA_TEMPERATURA =
  'Score médio (0-100) que a Amanda dá a cada conversa. A barrinha mostra a mistura dos leads avaliados: '
  + TEMPERATURAS.map((t) => t.rotulo.toLowerCase()).join(', ') + ' — do mais quente (vermelho) ao descarte (cinza).'

function NomeCanal({ id, rotulo, regua, divisao }: {
  id: string; rotulo: string; regua?: boolean
  divisao?: { google: number; site: number }
}) {
  const Icone = acharOrigem(id).icone
  return (
    <>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Icone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className={cn('text-sm font-semibold', regua ? 'text-muted-foreground' : 'text-foreground/85')}>
          {rotulo}
        </span>
      </span>
      {divisao && <DivisaoGoogleSite {...divisao} className="mt-0.5 block" />}
    </>
  )
}

function BarraTemperatura({ t }: { t: TemperaturaCanal | undefined }) {
  if (!t || t.avaliados === 0) return <span className="h-1.5 w-16 rounded-full bg-muted/50" />
  return (
    <span className="flex h-1.5 w-16 gap-px overflow-hidden rounded-full" role="img"
      aria-label={`${t.avaliados} leads avaliados`}>
      {TEMPERATURAS.map((d) => {
        const n = t[d.id]
        if (!n) return null
        return <span key={d.id} title={`${d.rotulo}: ${n}`} className={cn('h-full', d.barra)}
          style={{ width: `${(n / t.avaliados) * 100}%` }} />
      })}
    </span>
  )
}

function Linha({ l, i, maiorTaxa, temperatura, regua, divisao }: {
  l: LinhaCanal; i: number; maiorTaxa: number
  temperatura: TemperaturaCanal | undefined
  regua?: boolean
  divisao?: { google: number; site: number }
}) {
  const ticket = l.pedidos > 0 ? l.receita / l.pedidos : 0
  return (
    <tr className={tabela.tr}>
      <td className={cn(tabela.td, 'text-left')}>
        <NomeCanal id={l.id} rotulo={l.rotulo} regua={regua} divisao={divisao} />
      </td>
      <td className={cn(tabela.td, 'text-center tabular-nums text-foreground/80')}>{l.leads || '—'}</td>
      <td className={tabela.td}>
        <div className="mx-auto flex max-w-[170px] items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted/60">
            <div
              className={cn('h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none',
                regua ? 'bg-muted-foreground/40' : 'bg-primary')}
              style={{
                width: `${maiorTaxa > 0 ? Math.max((l.taxaOrcamento / maiorTaxa) * 100, l.taxaOrcamento > 0 ? 3 : 0) : 0}%`,
                opacity: regua ? undefined : intensidadeDaPosicao(i),
              }}
            />
          </div>
          <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums">
            {l.leads > 0 ? `${l.taxaOrcamento.toFixed(0)}%` : '—'}
          </span>
        </div>
      </td>
      <td className={tabela.td}>
        <div className="flex items-center justify-center gap-2">
          <span className="w-6 text-right text-sm tabular-nums text-foreground/80">
            {l.scoreMedio !== null ? l.scoreMedio.toFixed(0) : '—'}
          </span>
          <BarraTemperatura t={temperatura} />
        </div>
      </td>
      <td className={cn(tabela.td, 'text-center tabular-nums')}>{l.pedidos || '—'}</td>
      <td className={cn(tabela.td, 'text-right tabular-nums')}
        title={ticket > 0 ? `Ticket: ${formatCurrency(ticket)} por pedido` : undefined}>
        {l.receita > 0
          ? <span className="font-bold text-foreground">{formatCurrency(l.receita)}</span>
          : <span className="text-muted-foreground/40">—</span>}
      </td>
    </tr>
  )
}

function TabelaMesAMes({ porMes }: { porMes: MesAMes }) {
  if (porMes.canais.length === 0) {
    return <p className="py-6 text-center text-sm text-foreground/50">Nenhuma venda nos últimos 6 meses.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className={tabela.theadRow}>
            <th className={cn(tabela.th, 'text-left')}>Canal</th>
            {porMes.meses.map((m) => {
              const total = porMes.canais.reduce((s, c) => s + porMes.valor(m, c).total, 0)
              return (
                <th key={m} className={cn(tabela.th, 'text-center')}>
                  {rotuloMes(m)}
                  <span className="block text-xs font-bold normal-case tracking-normal tabular-nums text-foreground">
                    {total > 0 ? formatCurrency(total) : '—'}
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {porMes.canais.map((canal) => (
            <tr key={canal} className={tabela.tr}>
              <td className={cn(tabela.td, 'text-left')}>
                <NomeCanal id={canal} rotulo={acharOrigem(canal).rotulo} regua={canal === SEM_ORIGEM.id} />
              </td>
              {porMes.meses.map((m) => {
                const { n, total } = porMes.valor(m, canal)
                return (
                  <td key={m} className={cn(tabela.td, 'text-center tabular-nums')}>
                    {n > 0 ? (
                      <>
                        <span className="block font-semibold">{formatCurrency(total)}</span>
                        <span className="text-[11px] text-muted-foreground">{n} pedido{n > 1 ? 's' : ''}</span>
                      </>
                    ) : <span className="text-muted-foreground/30">—</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** a fatia de cada canal nas conversas do período: forte → fraco, "sem canal" em cinza */
function Participacao({ linhas, semCanal, total }: { linhas: LinhaCanal[]; semCanal: LinhaCanal | null; total: number }) {
  if (total === 0) return null
  const fatias = [
    ...linhas.filter((l) => l.leads > 0).map((l, i) => ({ l, cor: 'bg-primary', opacidade: intensidadeDaPosicao(i * 2) })),
    ...(semCanal && semCanal.leads > 0 ? [{ l: semCanal, cor: 'bg-muted-foreground/30', opacidade: 1 }] : []),
  ]
  return (
    <div className="mb-5">
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Conversas por canal">
        {fatias.map(({ l, cor, opacidade }) => (
          <div key={l.id} className={cn('h-full first:rounded-l-full last:rounded-r-full', cor)}
            style={{ width: `${(l.leads / total) * 100}%`, opacity: opacidade }}
            title={`${l.rotulo}: ${l.leads} conversas`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {fatias.map(({ l, cor, opacidade }) => (
          <span key={l.id} className="inline-flex items-center gap-1.5 text-xs text-foreground/70">
            <span className={cn('h-2 w-2 rounded-full', cor)} style={{ opacity: opacidade }} aria-hidden="true" />
            {l.rotulo}
            <span className="font-semibold tabular-nums text-foreground">{((l.leads / total) * 100).toFixed(0)}%</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export default function Canais({ canais, temperaturas, porMes, destaque }: {
  canais: DadosCanais
  temperaturas: Map<string, TemperaturaCanal>
  porMes: MesAMes
  destaque: { linha: LinhaCanal; vezes: number } | null
}) {
  const [visao, setVisao] = useState<'periodo' | 'meses'>('periodo')
  const linhas = canais.linhas.filter((l) => l.leads > 0 || l.receita > 0)
  const mostraSemCanal = canais.semCanal.leads > 0 || canais.semCanal.receita > 0
  const todas = mostraSemCanal ? [...linhas, canais.semCanal] : linhas
  const maiorTaxa = Math.max(1, ...todas.map((l) => l.taxaOrcamento))

  const cotados = todas.reduce((s, l) => s + l.cotados, 0)
  const pedidos = todas.reduce((s, l) => s + l.pedidos, 0)
  const receita = canais.receitaTotal
  const baixa = canais.pctCobertura < 50

  // todo o texto de apoio mora no ⓘ do cabeçalho (12/2026: a tela estava poluída)
  const explicacao = [
    `${canais.identificados} de ${canais.total} conversas trazem o canal.`,
    `${canais.vendasAtribuidas} de ${canais.vendasComTelefone} pedidos com telefone dá pra ligar a um canal (${formatCurrency(canais.receitaAtribuida)} de ${formatCurrency(canais.receitaTotal)}).`,
    destaque ? `Quem chega pelo ${destaque.linha.rotulo} pede orçamento ${destaque.vezes.toFixed(1)}× a taxa de quem chega sem canal marcado.` : '',
    'O canal é capturado pela Amanda na primeira mensagem; corrija no Semanário → abrir a venda → De onde veio este cliente.',
    canais.temCampanha ? '' : 'Nenhuma conversa traz campanha ainda, então não dá pra separar anúncio de busca orgânica.',
  ].filter(Boolean).join(' ')

  return (
    <SecaoAnalise
      icone={Compass}
      titulo="Canais"
      direita={
        <div className="flex items-center gap-3">
          <span className={cn('text-[11px]', baixa ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
            <InfoTooltip label={`${canais.pctCobertura.toFixed(0)}% com canal`} tip={explicacao} />
          </span>
          <div className={segmentado.trilho} role="tablist" aria-label="Visão dos canais">
            {([['periodo', 'No período'], ['meses', 'Mês a mês']] as const).map(([id, rotulo]) => (
              <button key={id} type="button" role="tab" aria-selected={visao === id}
                onClick={() => setVisao(id)}
                className={cn(segmentado.item, visao === id ? segmentado.ativo : segmentado.inativo)}>
                {rotulo}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {visao === 'meses' ? (
        <TabelaMesAMes porMes={porMes} />
      ) : todas.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">
          Nenhuma conversa e nenhum pedido neste período.
        </p>
      ) : (
        <>
          <Participacao linhas={linhas} semCanal={mostraSemCanal ? canais.semCanal : null} total={canais.total} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead>
                <tr className={tabela.theadRow}>
                  <th className={cn(tabela.th, 'text-left')}>Canal</th>
                  <th className={cn(tabela.th, 'text-center')}>Conversas</th>
                  <th className={cn(tabela.th, 'text-center')}>Pediram orçamento</th>
                  <th className={cn(tabela.th, 'text-center')}>
                    <InfoTooltip label="Qualidade" tip={LEGENDA_TEMPERATURA} />
                  </th>
                  <th className={cn(tabela.th, 'text-center')}>Pedidos</th>
                  <th className={cn(tabela.th, 'text-right')}>Faturamento</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <Linha key={l.id} l={l} i={i} maiorTaxa={maiorTaxa} temperatura={temperaturas.get(l.id)}
                    divisao={l.id === GOOGLE_SITE.id ? canais.divisaoGoogleSite : undefined} />
                ))}
                {mostraSemCanal && (
                  <Linha l={canais.semCanal} i={linhas.length} maiorTaxa={maiorTaxa}
                    temperatura={temperaturas.get(SEM_ORIGEM.id)} regua />
                )}
              </tbody>
              <tfoot>
                <tr className={tabela.tfootRow}>
                  <td className={cn(tabela.tfootCell, 'text-left')}>Total</td>
                  <td className={cn(tabela.tfootCell, 'text-center tabular-nums')}>{canais.total}</td>
                  <td className={cn(tabela.tfootCell, 'text-center tabular-nums')}>
                    {canais.total > 0 ? `${((cotados / canais.total) * 100).toFixed(0)}%` : '—'}
                  </td>
                  <td className={tabela.tfootCell} />
                  <td className={cn(tabela.tfootCell, 'text-center tabular-nums')}>{pedidos}</td>
                  <td className={cn(tabela.tfootCell, 'text-right tabular-nums text-foreground')}>{formatCurrency(receita)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </SecaoAnalise>
  )
}
