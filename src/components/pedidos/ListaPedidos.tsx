/**
 * Lista de pedidos — a sub-aba "Orçamentos".
 *
 * Responde em segundos "quem ainda não respondeu e quanto vale?". Uma linha
 * por pedido (`chavePedido`), status lido do Semanário (`ehVenda`) e, para quem
 * está sem resposta, o botão de cobrar no WhatsApp. O fechamento NÃO acontece
 * aqui: é todo no Semanário. Também não se cria orçamento aqui: o caminho é o
 * Calcular.
 *
 * Os dados chegam do Dashboard (já filtrados pelo Modo Foco); a aba fica
 * montada escondida quando se troca de área, então a URL só é ESCRITA em
 * interação do usuário, e só é LIDA quando traz um valor.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, ClipboardList, Filter, Search, X } from 'lucide-react'

import type { Orcamento } from '@/lib/supabase'
import type { ToastType } from '@/hooks/useToast'
import { useProfile } from '@/hooks/useProfile'
import { filterByPeriod } from '@/hooks/usePeriodFilter'
import { ADMIN_EMAIL } from '@/lib/constants'
import { cn } from '@/lib/utils'
import {
  agruparPedidos, contarPorStatus, filtrarPedidos, ordenarPedidos,
  type FiltroStatus, type OrdemPedidos,
} from '@/lib/pedidos'
import { Button } from '@/components/ui/primitives'
import EmptyState from '@/components/shared/EmptyState'
import AvisoErro from '@/components/shared/AvisoErro'
import { campoBusca, cartao, segmentado, tabela } from '@/components/shared/estilos'
import JanelaDados from '@/components/orcamentos/JanelaDados'
import EditOrcamentoForm from '@/components/orcamentos/EditOrcamentoForm'
import Flutuante from '@/components/conversas/Flutuante'
import { BotaoIcone } from '@/components/conversas/pecas'
import { LinhaPedido, LinhaPedidoMobile, COLUNAS_PEDIDO } from './LinhaPedido'
import DetalhePedido from './DetalhePedido'

type ToastFn = (type: ToastType, message: string, opts?: { duration?: number; undoAction?: () => void }) => void
type Periodo = 'semana' | 'mes' | 'tudo'

const POR_PAGINA = 50
const STATUS_PRINCIPAIS: { id: Exclude<FiltroStatus, 'sem-custo'>; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'sem-resposta', rotulo: 'Sem resposta' },
  { id: 'fechados', rotulo: 'Fechados' },
]
const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: 'semana', rotulo: 'Semana' },
  { id: 'mes', rotulo: 'Mês' },
  { id: 'tudo', rotulo: 'Tudo' },
]
const ehFiltro = (v: string | null): v is FiltroStatus =>
  v === 'todos' || v === 'sem-resposta' || v === 'fechados' || v === 'sem-custo'

export default function ListaPedidos({ data, loading, error, onRefetch, toast, onCustos }: {
  data: Orcamento[]
  loading: boolean
  error?: boolean
  onRefetch?: () => void
  toast: ToastFn
  /** abre a vista "Custos lançados" (só admin) */
  onCustos: () => void
}) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: profile } = useProfile()
  const admin = profile?.email === ADMIN_EMAIL || profile?.is_admin === true

  const [status, setStatus] = useState<FiltroStatus>(() => {
    const f = params.get('filtro')
    return ehFiltro(f) ? f : 'todos'
  })
  const [aberto, setAberto] = useState<string | null>(() => params.get('pedido'))
  const [busca, setBusca] = useState('')
  const [periodo, setPeriodo] = useState<Periodo>('tudo')
  const [ordem, setOrdem] = useState<OrdemPedidos>({ campo: 'data', direcao: 'desc' })
  const [pagina, setPagina] = useState(0)
  const [editando, setEditando] = useState<Orcamento | null>(null)
  const [menu, setMenu] = useState(false)
  const funil = useRef<HTMLButtonElement>(null)

  // a URL só manda quando traz valor (ex.: a rota antiga do Acompanhar chega com ?filtro=sem-resposta)
  const filtroUrl = params.get('filtro')
  const pedidoUrl = params.get('pedido')
  useEffect(() => { if (ehFiltro(filtroUrl)) setStatus(filtroUrl) }, [filtroUrl])
  useEffect(() => { if (pedidoUrl) setAberto(pedidoUrl) }, [pedidoUrl])
  // o não-admin não vê o filtro de custo
  useEffect(() => { if (status === 'sem-custo' && profile && !admin) setStatus('fechados') }, [status, profile, admin])

  function escreverUrl(chave: 'filtro' | 'pedido', valor: string | null) {
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (valor) n.set(chave, valor)
      else n.delete(chave)
      return n
    }, { replace: true })
  }

  function trocarStatus(s: FiltroStatus) {
    setStatus(s)
    escreverUrl('filtro', s === 'todos' ? null : s)
  }

  function alternar(chave: string) {
    const novo = aberto === chave ? null : chave
    setAberto(novo)
    escreverUrl('pedido', novo)
  }

  const pedidos = useMemo(() => agruparPedidos(data), [data])
  const buscados = useMemo(
    () => filtrarPedidos(filterByPeriod(pedidos, periodo, (p) => p.data), { busca }),
    [pedidos, periodo, busca])
  const contagem = useMemo(() => contarPorStatus(buscados), [buscados])
  const lista = useMemo(() => ordenarPedidos(filtrarPedidos(buscados, { status }), ordem), [buscados, status, ordem])

  useEffect(() => { setPagina(0) }, [status, busca, periodo, ordem])

  // pedido aberto pela URL: leva até a página dele, uma vez
  const levouAoAberto = useRef(false)
  useEffect(() => {
    if (levouAoAberto.current || !aberto || lista.length === 0) return
    const i = lista.findIndex((p) => p.chave === aberto)
    if (i >= 0) { setPagina(Math.floor(i / POR_PAGINA)); levouAoAberto.current = true }
  }, [aberto, lista])

  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA))
  const atual = Math.min(pagina, paginas - 1)
  const visiveis = lista.slice(atual * POR_PAGINA, (atual + 1) * POR_PAGINA)

  const filtrando = busca.trim() !== '' || periodo !== 'tudo' || status !== 'todos'
  function limpar() { setBusca(''); setPeriodo('tudo'); trocarStatus('todos') }

  function ordenarPor(campo: OrdemPedidos['campo']) {
    setOrdem((o) => (o.campo === campo ? { campo, direcao: o.direcao === 'desc' ? 'asc' : 'desc' } : { campo, direcao: 'desc' }))
  }

  const abrirItem = (o: Orcamento) => setEditando(o)
  const copiado = (t: string) => toast('success', `Telefone ${t} copiado`, { duration: 2000 })

  const detalhe = (chave: string) => {
    const p = lista.find((x) => x.chave === chave)
    return p ? <DetalhePedido pedido={p} admin={admin} onEditar={abrirItem} onCopiado={copiado} /> : null
  }

  const ariaSort = (campo: OrdemPedidos['campo']) =>
    ordem.campo === campo ? (ordem.direcao === 'desc' ? 'descending' : 'ascending') : 'none'
  const seta = (campo: OrdemPedidos['campo']) => (ordem.campo === campo ? (ordem.direcao === 'desc' ? ' ↓' : ' ↑') : '')

  /* ── peças ─────────────────────────────────────────────────────────────── */

  const seletorPeriodo = (classe?: string) => (
    <div className={cn(segmentado.trilho, 'w-fit', classe)} role="tablist" aria-label="Período">
      {PERIODOS.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={periodo === p.id} onClick={() => setPeriodo(p.id)}
          className={cn(segmentado.item, periodo === p.id ? segmentado.ativo : segmentado.inativo)}>
          {p.rotulo}
        </button>
      ))}
    </div>
  )

  const itemMenu = (ativo: boolean, rotulo: string, onClick: () => void, n?: number) => (
    <button key={rotulo} type="button" role="menuitemradio" aria-checked={ativo} onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
      <span className="min-w-0 flex-1 truncate">{rotulo}</span>
      {n != null && <span className="text-xs tabular-nums text-muted-foreground">{n}</span>}
      <Check className={cn('h-3.5 w-3.5 shrink-0 text-primary', !ativo && 'invisible')} aria-hidden="true" />
    </button>
  )

  const tituloMenu = (t: string, classe?: string) => (
    <p className={cn('px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground', classe)}>{t}</p>
  )

  const cabecalhoTabela = (
    <thead>
      <tr className={tabela.theadRow}>
        <th className={cn(tabela.th, 'pl-10 text-left')}>Cliente</th>
        <th className={cn(tabela.th, 'text-center')}>Itens</th>
        <th className={cn(tabela.th, tabela.thOrdenavel, 'text-center')} aria-sort={ariaSort('total')}>
          <button type="button" onClick={() => ordenarPor('total')} className="uppercase tracking-wider">Total{seta('total')}</button>
        </th>
        <th className={cn(tabela.th, tabela.thOrdenavel, 'text-center')} aria-sort={ariaSort('data')}>
          <button type="button" onClick={() => ordenarPor('data')} className="uppercase tracking-wider">Data{seta('data')}</button>
        </th>
        <th className={cn(tabela.th, 'text-center')}>Status</th>
        <th className={cn(tabela.th, 'text-center')}>Cobrar</th>
      </tr>
    </thead>
  )

  /* ── corpo ─────────────────────────────────────────────────────────────── */

  let corpo: React.ReactNode
  if (error) {
    corpo = <AvisoErro mensagem="Não consegui carregar os pedidos." aoTentar={onRefetch} />
  } else if (loading) {
    corpo = (
      <>
        <div className={cn(tabela.container, 'hidden md:block')} aria-busy="true" aria-label="Carregando pedidos">
          <table className="w-full">
            {cabecalhoTabela}
            <tbody>
              {Array.from({ length: 8 }, (_, i) => (
                <tr key={i} className="border-b border-border/60 last:border-0">
                  {Array.from({ length: COLUNAS_PEDIDO }, (_, j) => (
                    <td key={j} className={tabela.td}>
                      <div className={cn('skeleton-shimmer mx-auto h-4 rounded', j === 0 ? 'w-32' : 'w-16')} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={cn(cartao, 'md:hidden')} aria-busy="true" aria-label="Carregando pedidos">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="space-y-2 border-b border-border/60 px-3 py-3 last:border-0">
              <div className="skeleton-shimmer h-4 w-2/3 rounded" />
              <div className="skeleton-shimmer h-3 w-1/3 rounded" />
            </li>
          ))}
        </ul>
      </>
    )
  } else if (pedidos.length === 0) {
    corpo = (
      <EmptyState icon={ClipboardList} title="Nenhum pedido ainda"
        description="Os pedidos aparecem aqui quando você gera um orçamento em Calcular"
        action={{ label: 'Novo orçamento', onClick: () => navigate('/orcamentos/calcular-orcamento') }} />
    )
  } else if (lista.length === 0) {
    const todoMundo = status === 'sem-resposta' && !busca.trim() && periodo === 'tudo'
    corpo = todoMundo
      ? <EmptyState icon={Check} title="Todo mundo respondeu." description="Nenhum pedido esperando resposta." />
      : <EmptyState icon={Search} title="Nenhum pedido com esses filtros" action={{ label: 'Limpar filtros', onClick: limpar }} />
  } else {
    corpo = (
      <>
        <div className={cn(tabela.container, 'hidden md:block')}>
          <table className="w-full">
            {cabecalhoTabela}
            <tbody>
              {visiveis.map((p) => (
                <LinhaPedido key={p.chave} pedido={p} aberto={aberto === p.chave}
                  onAlternar={() => alternar(p.chave)} onSemTelefone={() => abrirItem(p.itens[0])}>
                  {aberto === p.chave && detalhe(p.chave)}
                </LinhaPedido>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={cn(cartao, 'overflow-hidden md:hidden')}>
          {visiveis.map((p) => (
            <LinhaPedidoMobile key={p.chave} pedido={p} aberto={aberto === p.chave}
              onAlternar={() => alternar(p.chave)} onSemTelefone={() => abrirItem(p.itens[0])}>
              {aberto === p.chave && detalhe(p.chave)}
            </LinhaPedidoMobile>
          ))}
        </ul>
        <Paginacao atual={atual} paginas={paginas} total={lista.length} irPara={setPagina} />
      </>
    )
  }

  return (
    <div className="space-y-3">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-base font-semibold">Pedidos</h2>
          <span className="text-sm tabular-nums text-muted-foreground">{loading ? '…' : contagem.todos}</span>
          {admin && (
            <button type="button" onClick={onCustos}
              className="ml-2 rounded text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
              Custos lançados
            </button>
          )}
        </div>
        <JanelaDados className="hidden md:ml-auto md:flex md:justify-end" />
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:gap-3">
        <div className="relative min-w-0 w-full md:order-1 md:w-auto md:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" aria-hidden="true" />
          <input id="filter-search-input" type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
            placeholder="Cliente ou telefone…" aria-label="Buscar pedido por cliente ou telefone"
            className={cn(campoBusca, 'pr-8 [&::-webkit-search-cancel-button]:hidden')} />
          {busca && (
            <button type="button" onClick={() => setBusca('')} aria-label="Limpar busca" title="Limpar busca"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className={cn(segmentado.trilho, 'min-w-0 flex-1 md:w-fit md:flex-none')} role="tablist" aria-label="Filtrar por status">
          {STATUS_PRINCIPAIS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={status === s.id} onClick={() => trocarStatus(s.id)}
              className={cn(segmentado.item, 'flex-1 px-1.5 md:flex-none md:px-3', status === s.id ? segmentado.ativo : segmentado.inativo)}>
              {s.rotulo}
              <span className="ml-1 tabular-nums opacity-70">{contagem[s.id]}</span>
            </button>
          ))}
        </div>
        {seletorPeriodo('hidden md:order-2 md:flex')}
        <BotaoIcone ref={funil} rotulo="Mais filtros" ativo={menu || periodo !== 'tudo' || status === 'sem-custo'}
          aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu((m) => !m)}
          className={cn('relative h-9 w-9 shrink-0 border border-border bg-card md:order-3', !admin && 'md:hidden')}>
          <Filter className="h-4 w-4" aria-hidden="true" />
          {(periodo !== 'tudo' || status === 'sem-custo') && (
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card md:hidden" aria-hidden="true" />
          )}
        </BotaoIcone>
        <Flutuante ancora={funil} aberto={menu} fechar={() => setMenu(false)} rotulo="Mais filtros" largura={232}>
          <div className="md:hidden">
            {tituloMenu('Período')}
            {PERIODOS.map((p) => itemMenu(periodo === p.id, p.rotulo, () => { setPeriodo(p.id); setMenu(false) }))}
          </div>
          {admin && (
            <div className="max-md:mt-1 max-md:border-t max-md:border-border max-md:pt-1">
              {tituloMenu('Admin')}
              {itemMenu(status === 'sem-custo', 'Fechados sem custo',
                () => { trocarStatus(status === 'sem-custo' ? 'todos' : 'sem-custo'); setMenu(false) }, contagem['sem-custo'])}
            </div>
          )}
        </Flutuante>
      </div>

      {status === 'sem-custo' && (
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Filtrando</span>
          <button type="button" onClick={() => trocarStatus('todos')} aria-label="Tirar o filtro Fechados sem custo"
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 py-1 pl-2.5 pr-1.5 font-semibold transition-colors hover:bg-muted/40">
            Fechados sem custo<span className="tabular-nums opacity-60">{contagem['sem-custo']}</span>
            <X className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>
      )}

      {corpo}

      {filtrando && lista.length > 0 && !loading && !error && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={limpar}>Limpar filtros</Button>
        </div>
      )}

      <JanelaDados className="md:hidden" />

      {editando && <EditOrcamentoForm orcamento={editando} onClose={() => setEditando(null)} toast={toast} />}
    </div>
  )
}

function Paginacao({ atual, paginas, total, irPara }: {
  atual: number; paginas: number; total: number; irPara: (p: number) => void
}) {
  const de = atual * POR_PAGINA + 1
  const ate = Math.min(total, (atual + 1) * POR_PAGINA)
  // até 7 páginas mostra todas; acima disso, a primeira, a última e a vizinhança da atual
  const numeros = paginas <= 7
    ? Array.from({ length: paginas }, (_, i) => i)
    : [...new Set([0, atual - 1, atual, atual + 1, paginas - 1])].filter((i) => i >= 0 && i < paginas).sort((a, b) => a - b)
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-xs text-muted-foreground">
      <span className="tabular-nums">{de}–{ate} de {total}</span>
      {paginas > 1 && (
        <nav className="flex items-center gap-1" aria-label="Páginas">
          <Button variant="ghost" size="sm" disabled={atual === 0} onClick={() => irPara(atual - 1)} aria-label="Página anterior">
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          {numeros.map((i, k) => (
            <span key={i} className="flex items-center">
              {k > 0 && i - numeros[k - 1] > 1 && <span className="px-1" aria-hidden="true">…</span>}
              <button type="button" onClick={() => irPara(i)} aria-current={i === atual ? 'page' : undefined}
                className={cn('min-w-7 rounded-md px-2 py-1 font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                  i === atual ? 'text-primary' : 'hover:bg-muted/40 hover:text-foreground')}>
                {i + 1}
              </button>
            </span>
          ))}
          <Button variant="ghost" size="sm" disabled={atual >= paginas - 1} onClick={() => irPara(atual + 1)} aria-label="Próxima página">
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  )
}
