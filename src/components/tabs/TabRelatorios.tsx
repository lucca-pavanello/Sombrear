/**
 * Relatórios — a página única que juntou "Por canal" e "Análises" (12/2026).
 *
 * As duas sub-abas repetiam funil, tabela por canal e faturamento, e a "Análises" ainda
 * embutia o painel de vendas com filtro próprio (a página dizia "Este mês" e o painel
 * mostrava "Tudo"). Agora é um período, um PDF e uma leitura de cima para baixo:
 *
 *   Resumo (dinheiro + curva) → Funil → Canais → Rentabilidade → O que trava → Produtos
 *   → Carteira → vendas do período → hora de pico e atividade. Vendedores logo após o
 *   Movimento; o antigo painel de vendas recolhido foi espalhado pelas seções (12/2026). Os Resumos da IA saíram
 *   (12/2026): os números deles não batiam com as vendas ("sem venda" em semana com venda).
 *
 * Duas regras de honestidade continuam: toda seção diz de onde vem o número, e a
 * comparação com o período anterior é pro-rata (22 dias contra um mês inteiro daria
 * "-68%", que é calendário, não queda).
 */
import { useMemo, useState } from 'react'
import { dataVenda, ehTeste, ehVenda, noPeriodo, receita } from '@/lib/analises/base'
import { ChevronRight, FileDown, Users } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import type { Orcamento } from '@/lib/supabase'
import { useCrmLeads, mapaLeadsPorTelefone, acharLeadPorTelefone, normalizarTelefone } from '@/hooks/useAgenteIA'
import { useScrollReveal } from '@/hooks/useScrollReveal'
import { intervaloAtual, periodoAnterior, rotuloAnterior, variacaoPct } from '@/lib/periodos'
import {
  baseObjecoes, rankearObjecoes, coberturaIA, sensibilidadePreco,
  calcularFunil, demandaVsReceita, termometro, analiseDeCanal, temperaturaPorCanal,
  resumoDinheiro, receitaPorMes, movimento, rentabilidadePorModelo, rentabilidadePorTecido, destaqueDeCanal,
  manchete as montarManchete,
} from '@/lib/analises'
import { mesAMes } from '@/lib/relatorios/porCanal'
import { acharCanal } from '@/components/agente/SeloOrigem'
import { CustomSelect } from '@/components/ui/CustomSelect'
import DatePicker from '@/components/ui/DatePicker'
import { Button } from '@/components/ui/primitives'
import JanelaDados from '@/components/orcamentos/JanelaDados'
import AvisoErro from '@/components/shared/AvisoErro'
import OrcamentosFechadosCard from '@/components/orcamentos/OrcamentosFechadosCard'

import Resumo from '@/components/analises/Resumo'
import Movimento from '@/components/analises/Movimento'
import Vendedores, { type LinhaVendedor } from '@/components/analises/Vendedores'
import Canais from '@/components/analises/Canais'
import CoberturaIA from '@/components/analises/CoberturaIA'
import ParedeObjecoes from '@/components/analises/ParedeObjecoes'
import DemandaProdutos from '@/components/analises/DemandaProdutos'
import TermometroLeads from '@/components/analises/TermometroLeads'
import BlocoDinheiro from '@/components/analises/BlocoDinheiro'
import BlocoOperacional from '@/components/analises/operacional/BlocoOperacional'
import { exportarPdf } from '@/components/analises/exportarPdf'

interface Props {
  data: Orcamento[]
  isLoading?: boolean
  error?: boolean
  resetKey?: number
  /** vendedor em foco no Dashboard — os orçamentos vêm filtrados por ele, as conversas não */
  focoResponsavel?: string
}

const PERIODOS = [
  { value: 'mes', label: 'Este mês' },
  { value: 'mes_passado', label: 'Mês passado' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'ano', label: 'Este ano' },
  { value: 'todos', label: 'Tudo' },
  { value: 'custom', label: 'Escolher datas' },
]

/** Só faz sentido recortar o anterior quando o atual ainda está correndo. */
const PERIODOS_EM_CURSO = new Set(['mes', 'ano'])

/** Uma linha por responsável: o que vendeu e quantos orçamentos fez no período. */
function porVendedor(data: Orcamento[], faixa: ReturnType<typeof intervaloAtual>): LinhaVendedor[] {
  const mapa = new Map<string, LinhaVendedor>()
  const pega = (nome: string) => {
    const l = mapa.get(nome) ?? { nome, faturamento: 0, vendas: 0, orcamentos: 0 }
    mapa.set(nome, l)
    return l
  }
  for (const o of data) {
    if (ehTeste(o)) continue
    const nome = o.responsavel?.trim() || 'Sem responsável'
    if (ehVenda(o) && noPeriodo(dataVenda(o), faixa)) {
      const l = pega(nome)
      l.vendas++
      l.faturamento += receita(o)
    }
    if (noPeriodo(o.created_at, faixa)) pega(nome).orcamentos++
  }
  return [...mapa.values()].sort((a, b) => b.faturamento - a.faturamento || b.orcamentos - a.orcamentos)
}

function Esqueleto() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando os relatórios">
      <div className="grid gap-6 rounded-2xl border bg-card p-6 shadow-sm lg:grid-cols-[1fr_1.25fr]">
        <div className="space-y-3">
          <div className="h-3 w-40 rounded skeleton-shimmer" />
          <div className="h-12 w-64 rounded skeleton-shimmer" />
          <div className="h-3 w-28 rounded skeleton-shimmer" />
          <div className="h-10 w-full rounded skeleton-shimmer" />
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[0, 1, 2].map(i => <div key={i} className="h-12 rounded skeleton-shimmer" />)}
          </div>
        </div>
        <div className="h-[230px] rounded-xl skeleton-shimmer" />
      </div>
      {[0, 1, 2].map(i => (
        <div key={i}>
          <div className="h-4 w-40 rounded skeleton-shimmer" />
          <div className="mt-3 h-56 rounded-xl border bg-card shadow-sm" />
        </div>
      ))}
    </div>
  )
}

export default function TabRelatorios({ data, isLoading, error, resetKey, focoResponsavel }: Props) {
  const { data: leads = [], isPending: carregandoLeads, isError: erroLeads, refetch: releLeads } = useCrmLeads()
  const qc = useQueryClient()

  const [periodo, setPeriodo] = useState('mes')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [baixando, setBaixando] = useState(false)

  const prorata = PERIODOS_EM_CURSO.has(periodo)
  const faixaAtual = useMemo(() => intervaloAtual(periodo, de, ate), [periodo, de, ate])
  const faixaAnterior = useMemo(
    () => periodoAnterior(periodo, de, ate, new Date(), prorata),
    [periodo, de, ate, prorata],
  )

  const mapaTel = useMemo(() => mapaLeadsPorTelefone(leads), [leads])

  const calc = useMemo(() => {
    const base = baseObjecoes(leads, faixaAtual, faixaAnterior)
    const baseAnterior = baseObjecoes(leads, faixaAnterior, null)
    const funil = calcularFunil(leads, data, faixaAtual, mapaTel, normalizarTelefone)
    const dinheiro = resumoDinheiro(data, faixaAtual)

    // "faixa nula" significa TUDO nas funções de cálculo: sem faixa anterior, sem comparação
    const anterior = faixaAnterior ? { dinheiro: resumoDinheiro(data, faixaAnterior) } : null

    // telefones que já viraram pedido — o termômetro não cobra quem já comprou
    const telefonesComVenda = new Set(
      data.filter((o) => o.fechado === true && o.telefone).map((o) => normalizarTelefone(o.telefone)),
    )

    const demanda = demandaVsReceita(base.analisadas, data, faixaAtual)
    const objecoes = rankearObjecoes(base)
    const canais = analiseDeCanal(leads, data, faixaAtual, (tel) => acharLeadPorTelefone(mapaTel, tel))
    // venda de balcão sem canal marcado herda o canal do lead com o mesmo telefone
    const canalDaVenda = (o: Orcamento) =>
      acharCanal(o.origem || acharLeadPorTelefone(mapaTel, o.telefone)?.origem || null).id

    return {
      base,
      funil,
      dinheiro,
      objecoes,
      demanda,
      cobertura: coberturaIA(leads, base),
      sensibilidade: sensibilidadePreco(base),
      termo: termometro(leads, faixaAtual, (l) => {
        const tel = normalizarTelefone(l.whatsapp ?? l.identificador_usuario)
        return !!tel && telefonesComVenda.has(tel)
      }),
      canais,
      temperaturas: temperaturaPorCanal(leads, faixaAtual),
      canaisMesAMes: mesAMes(data, canalDaVenda),
      destaqueCanal: destaqueDeCanal(canais),
      porMes: receitaPorMes(data),
      vendasDoPeriodo: data.filter((o) => ehVenda(o) && !ehTeste(o) && noPeriodo(dataVenda(o), faixaAtual)),
      orcamentosDoPeriodo: data.filter((o) => noPeriodo(o.created_at, faixaAtual)),
      vendedores: porVendedor(data, faixaAtual),
      movimento: movimento(leads, data, faixaAtual),
      porModelo: rentabilidadePorModelo(data, faixaAtual),
      porTecido: rentabilidadePorTecido(data, faixaAtual),
      deltas: {
        receita: anterior ? variacaoPct(dinheiro.receita, anterior.dinheiro.receita) : null,
        pedidos: anterior ? variacaoPct(dinheiro.pedidos, anterior.dinheiro.pedidos) : null,
        ticket: anterior ? variacaoPct(dinheiro.ticketPorPedido ?? 0, anterior.dinheiro.ticketPorPedido ?? 0) : null,
      },
      naoAnalisadoAnterior: baseAnterior.analisadas.length === 0,
    }
  }, [leads, data, faixaAtual, faixaAnterior, mapaTel])

  const rotuloPeriodo = PERIODOS.find((p) => p.value === periodo)?.label ?? ''
  const manchete = useMemo(
    () => montarManchete(rotuloPeriodo, calc.funil, calc.dinheiro),
    [rotuloPeriodo, calc],
  )
  const rotuloComparacao = rotuloAnterior(periodo, prorata)

  const containerRef = useScrollReveal([data, leads, periodo])

  async function baixarPdf() {
    setBaixando(true)
    try {
      await exportarPdf({
        rotuloPeriodo, manchete,
        funil: calc.funil, dinheiro: calc.dinheiro,
        objecoes: calc.objecoes, analisadas: calc.base.analisadas.length,
        demanda: calc.demanda.linhas, canais: calc.canais, porModelo: calc.porModelo,
      })
    } finally {
      setBaixando(false)
    }
  }

  // Os quatro estados: cabeçalho e filtro ficam de pé em todos; sem dado lido, só o erro
  // (nunca zeros); com dado em cache e erro na releitura, o aviso vai por cima do dado.
  const carregando = isLoading || carregandoLeads
  const semOrcamentos = !!error && data.length === 0
  const semConversas = erroLeads && leads.length === 0
  const tentarDeNovo = () => {
    if (error) void qc.refetchQueries({ queryKey: ['orcamentos'] })
    if (erroLeads) void releLeads()
  }

  return (
    <div className="space-y-6" ref={containerRef}>
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-foreground/40">Dashboard</span>
          <ChevronRight className="h-3 w-3 text-foreground/30" aria-hidden="true" />
          <span className="text-xs font-medium text-primary">Relatórios</span>
        </div>
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Relatórios</h2>
      </div>

      <div className="sticky top-2 z-20 mx-auto flex w-fit flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 shadow-sm backdrop-blur">
        <CustomSelect className="w-44 py-2" value={periodo} onChange={setPeriodo} options={PERIODOS} />
        {periodo === 'custom' && (
          <>
            <DatePicker value={de} onChange={setDe} placeholder="De" className="w-40" />
            <DatePicker value={ate} onChange={setAte} placeholder="Até" min={de || undefined} className="w-40" />
          </>
        )}
        <Button variant="outline" onClick={baixarPdf} loading={baixando} disabled={carregando || semOrcamentos || semConversas}>
          {!baixando && <FileDown className="h-4 w-4" aria-hidden="true" />}
          PDF
        </Button>
      </div>

      {/* O foco por vendedor vale para os pedidos, nunca para as conversas (o CRM não tem dono) */}
      {focoResponsavel && (
        <p className="flex items-center justify-center gap-2 text-center text-xs text-foreground/55">
          <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          Pedidos de <strong className="font-semibold text-foreground/75">{focoResponsavel}</strong>; conversas da loja inteira.
        </p>
      )}

      {carregando ? (
        <Esqueleto />
      ) : semOrcamentos || semConversas ? (
        <AvisoErro
          mensagem={semOrcamentos ? 'Não consegui ler os pedidos agora.' : 'Não consegui ler as conversas agora.'}
          aoTentar={tentarDeNovo} className="py-8" />
      ) : (
        <>
          {(error || erroLeads) && (
            <AvisoErro mensagem="Não consegui atualizar agora. Mostrando o que foi lido por último."
              aoTentar={tentarDeNovo} />
          )}

          <Resumo
            dinheiro={calc.dinheiro}
            rotuloComparacao={rotuloComparacao}
            rotuloPeriodo={rotuloPeriodo}
            deltas={calc.deltas}
            porMes={calc.porMes}
            resetKey={resetKey}
          />

          <Movimento pontos={calc.movimento.pontos} granularidade={calc.movimento.granularidade} resetKey={resetKey} />

          <Vendedores linhas={calc.vendedores} />

          <Canais canais={calc.canais} temperaturas={calc.temperaturas}
            porMes={calc.canaisMesAMes} destaque={calc.destaqueCanal} />

          <BlocoDinheiro porModelo={calc.porModelo} porTecido={calc.porTecido} />

          <DemandaProdutos
            linhas={calc.demanda.linhas}
            totalConversas={calc.demanda.totalConversas}
            totalReceita={calc.demanda.totalReceita}
            conversas={calc.base.analisadas}
          />

          <ParedeObjecoes
            linhas={calc.objecoes}
            analisadas={calc.base.analisadas.length}
            naoCliente={calc.base.naoCliente.length}
            rotuloComparacao={calc.naoAnalisadoAnterior ? '' : rotuloComparacao}
            cobertura={<CoberturaIA cobertura={calc.cobertura} />}
            conversas={calc.base.analisadas}
          />

          <TermometroLeads termometro={calc.termo} sensibilidade={calc.sensibilidade} />

          <OrcamentosFechadosCard data={calc.vendasDoPeriodo} />

          <BlocoOperacional doPeriodo={calc.orcamentosDoPeriodo} todos={data} />
        </>
      )}

      <JanelaDados />
    </div>
  )
}
