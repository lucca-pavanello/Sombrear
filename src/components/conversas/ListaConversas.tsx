import { useMemo, useRef, useState } from 'react'
import { Bell, BellOff, Bot, Check, Filter, MessagesSquare, Search, Settings2, X } from 'lucide-react'
import EmptyState from '@/components/shared/EmptyState'
import AvisoErro from '@/components/shared/AvisoErro'
import SeloComEquipe from '@/components/agente/SeloComEquipe'
import { campoBusca, segmentado } from '@/components/shared/estilos'
import { useSomMensagem } from '@/lib/conversas/som'
import {
  aguardando, buscar, contarPorFiltro, encerrada, FILTROS, nomeDaConversa, passaFiltro, previaDaConversa, quandoNaLista,
  telefoneLegivel, type Conversa, type Filtro,
} from '@/lib/conversas/lista'
import { ESTILO_COR, etiquetasDaLista, passaEtiqueta } from '@/lib/conversas/etiquetas'
import { cn } from '@/lib/utils'
import { EtiquetasDaConversa, GerenciarEtiquetas, useCatalogo } from './Etiquetas'
import Flutuante from './Flutuante'
import { BotaoIcone, Iniciais } from './pecas'

/**
 * Os filtros no molde do CRM da MIP ("parece tudo jogado"): os do dia a dia à vista num
 * segmentado; quem atende e as encerradas no menu do funil. Um filtro de status por vez.
 * Embaixo, as etiquetas em fichas, como no WhatsApp Business: clicar filtra, dá para somar.
 */
type Principal = 'todas' | 'nao_lidas' | 'aguardando'
const PRINCIPAIS: Principal[] = ['todas', 'nao_lidas', 'aguardando']
const GRUPOS: { titulo: string; filtros: Exclude<Filtro, Principal>[] }[] = [
  { titulo: 'Quem atende', filtros: ['humano', 'ia'] },
  { titulo: 'Arquivo', filtros: ['encerradas'] },
]
const DADOS = Object.fromEntries(FILTROS.map(f => [f.valor, f])) as Record<Filtro, typeof FILTROS[number]>
const ehPrincipal = (f: Filtro): f is Principal => (PRINCIPAIS as Filtro[]).includes(f)

/**
 * A coluna da esquerda: busca, filtros e as conversas, da mais recente para a mais antiga.
 * Pergunta dos 5 segundos: "quem está esperando resposta?" — por isso o ponto de não lida e o
 * filtro Aguardando ficam à vista.
 */
export default function ListaConversas({ conversas, carregando, erro, tentar, selecionada, selecionar, provisoria }: {
  conversas: Conversa[]
  carregando: boolean
  erro: boolean
  tentar: () => void
  selecionada: number | null
  selecionar: (c: Conversa) => void
  /** banco ainda sem a migration da aba: sem encerradas e sem não lidas */
  provisoria: boolean
}) {
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [escolhidas, setEscolhidas] = useState<string[]>([])
  const [menu, setMenu] = useState(false)
  const [gerenciar, setGerenciar] = useState(false)
  const funil = useRef<HTMLButtonElement>(null)
  const som = useSomMensagem()
  const { mapa } = useCatalogo()

  // sem a migration, os filtros que dependem das tabelas novas não aparecem
  const disponivel = (f: Filtro) => !provisoria || (f !== 'nao_lidas' && f !== 'encerradas')
  const secundario = ehPrincipal(filtro) ? null : filtro
  // os números de status contam dentro das etiquetas escolhidas; os das etiquetas, dentro do status
  const comEtiqueta = useMemo(() => conversas.filter(c => passaEtiqueta(c, escolhidas)), [conversas, escolhidas])
  const contagem = useMemo(() => contarPorFiltro(comEtiqueta), [comEtiqueta])
  const doStatus = useMemo(() => conversas.filter(c => passaFiltro(c, filtro)), [conversas, filtro])
  const fichas = useMemo(
    () => etiquetasDaLista(doStatus, mapa).filter(e => e.n > 0 || escolhidas.includes(e.nome)),
    [doStatus, mapa, escolhidas])
  const lista = useMemo(() => buscar(doStatus.filter(c => passaEtiqueta(c, escolhidas)), busca), [doStatus, escolhidas, busca])
  const alternar = (nome: string) => setEscolhidas(xs => xs.includes(nome) ? xs.filter(x => x !== nome) : [...xs, nome])
  const limpar = () => { setBusca(''); setFiltro('todas'); setEscolhidas([]) }
  const filtrando = filtro !== 'todas' || escolhidas.length > 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2.5 border-b border-border p-3">
        <div className="flex items-center gap-2">
          <MessagesSquare className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold tracking-wide">Conversas</h2>
          <span className="text-xs tabular-nums text-muted-foreground">{contagem.todas}</span>
          <BotaoIcone
            rotulo={som.ligado ? 'Som de mensagem nova ligado. Clique para desligar.' : 'Som de mensagem nova desligado. Clique para ligar.'}
            ativo={som.ligado} onClick={som.trocar} className="ml-auto h-8 w-8"
          >
            {som.ligado ? <Bell className="h-4 w-4" aria-hidden="true" /> : <BellOff className="h-4 w-4" aria-hidden="true" />}
          </BotaoIcone>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" aria-hidden="true" />
          <input
            type="search" value={busca} onChange={e => setBusca(e.target.value)}
            placeholder="Buscar por nome ou telefone" aria-label="Buscar conversa"
            className={cn(campoBusca, 'pr-8 [&::-webkit-search-cancel-button]:hidden')}
          />
          {busca && (
            <button type="button" onClick={() => setBusca('')} title="Limpar busca" aria-label="Limpar busca"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className={cn(segmentado.trilho, 'min-w-0 flex-1')} role="tablist" aria-label="Filtrar conversas">
            {PRINCIPAIS.filter(disponivel).map(v => (
              <button
                key={v} type="button" role="tab" aria-selected={filtro === v} title={DADOS[v].titulo}
                onClick={() => setFiltro(v)}
                className={cn(segmentado.item, 'flex-1 px-1.5', filtro === v ? segmentado.ativo : segmentado.inativo)}
              >
                {DADOS[v].rotulo}
                {contagem[v] > 0 && <span className="ml-1 tabular-nums opacity-70">{contagem[v]}</span>}
              </button>
            ))}
          </div>
          <BotaoIcone
            ref={funil} rotulo={secundario ? `Mais filtros: ${DADOS[secundario].rotulo}` : 'Mais filtros'}
            ativo={!!secundario || menu} aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(m => !m)}
            className={cn('relative h-9 w-9 border', secundario ? 'border-primary/40 bg-primary/5' : 'border-border')}
          >
            <Filter className="h-4 w-4" aria-hidden="true" />
            {secundario && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" aria-hidden="true" />}
          </BotaoIcone>
          <Flutuante ancora={funil} aberto={menu} fechar={() => setMenu(false)} rotulo="Mais filtros" largura={232}>
            {GRUPOS.map((g, i) => {
              const filtros = g.filtros.filter(disponivel)
              if (!filtros.length) return null
              return (
                <div key={g.titulo} className={cn(i > 0 && 'mt-1 border-t border-border pt-1')}>
                  <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{g.titulo}</p>
                  {filtros.map(v => (
                    <button
                      key={v} type="button" role="menuitemradio" aria-checked={filtro === v} title={DADOS[v].titulo}
                      onClick={() => { setFiltro(filtro === v ? 'todas' : v); setMenu(false) }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1 truncate">{DADOS[v].rotulo}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{contagem[v]}</span>
                      <Check className={cn('h-3.5 w-3.5 shrink-0 text-primary', filtro !== v && 'invisible')} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )
            })}
          </Flutuante>
        </div>
        {secundario && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Filtrando</span>
            <button type="button" onClick={() => setFiltro('todas')} aria-label={`Tirar o filtro ${DADOS[secundario].rotulo}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 py-1 pl-2.5 pr-1.5 font-semibold transition-colors hover:bg-primary/10">
              {DADOS[secundario].rotulo}<span className="tabular-nums opacity-60">{contagem[secundario]}</span><X className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        )}
        {!provisoria && (
          <div className="-mx-3 flex items-center gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrar por etiqueta">
            {fichas.map(e => {
              const marcada = escolhidas.includes(e.nome)
              return (
                <button
                  key={e.nome} type="button" aria-pressed={marcada} onClick={() => alternar(e.nome)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                    marcada ? ESTILO_COR[e.cor].pilula : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', ESTILO_COR[e.cor].ponto)} aria-hidden="true" />
                  {e.rotulo}
                  <span className="tabular-nums opacity-60">{e.n}</span>
                  {marcada && <X className="h-3 w-3" aria-hidden="true" />}
                </button>
              )
            })}
            <button
              type="button" onClick={() => setGerenciar(true)} title="Criar, pintar e apagar etiquetas"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <Settings2 className="h-3 w-3" aria-hidden="true" />{fichas.length ? 'Etiquetas' : 'Criar etiquetas'}
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {carregando ? (
          <ul aria-busy="true" aria-label="Carregando conversas">
            {[0, 1, 2, 3, 4, 5].map(i => (
              <li key={i} className="flex items-center gap-3 border-b border-border/60 px-3 py-3">
                <div className="h-9 w-9 shrink-0 rounded-full skeleton-shimmer" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/5 rounded skeleton-shimmer" />
                  <div className="h-3 w-4/5 rounded skeleton-shimmer" />
                </div>
              </li>
            ))}
          </ul>
        ) : erro ? (
          <AvisoErro className="m-3" mensagem="Não deu para carregar as conversas." aoTentar={tentar} />
        ) : !lista.length ? (
          <EmptyState
            icon={MessagesSquare} className="px-4 py-12"
            title={busca ? 'Nenhuma conversa com essa busca' : !filtrando ? 'Nenhuma conversa aberta' : 'Nada neste filtro'}
            description={busca ? 'Confira o nome ou tente só o final do telefone.' : !filtrando ? 'Quando um cliente escrever no WhatsApp, a conversa aparece aqui.' : undefined}
            action={busca || filtrando ? { label: 'Ver todas as abertas', onClick: limpar } : undefined}
          />
        ) : (
          <ul>
            {lista.map(c => {
              const ativa = c.conversa_id === selecionada
              const nome = nomeDaConversa(c)
              return (
                <li key={c.conversa_id}>
                  <button
                    type="button" onClick={() => selecionar(c)} aria-current={ativa ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 border-b border-border/60 px-3 py-3 text-left transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
                      ativa ? 'bg-muted/70' : 'hover:bg-muted/30',
                    )}
                  >
                    <Iniciais nome={nome} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={cn('truncate text-sm', c.nao_lida ? 'font-bold text-foreground' : 'font-semibold text-foreground/90')}>{nome}</span>
                        <span className={cn('ml-auto shrink-0 text-[11px] tabular-nums', c.nao_lida ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                          {quandoNaLista(c.ultima_mensagem_em)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn('truncate text-xs', c.nao_lida ? 'font-medium text-foreground/80' : 'text-muted-foreground')}>{previaDaConversa(c)}</span>
                        {c.nao_lida && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Não lida" />}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {c.nome && <span className="text-[11px] tabular-nums text-muted-foreground/80">{telefoneLegivel(c.telefone)}</span>}
                        {encerrada(c) ? (
                          <span className="rounded-full border px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">encerrada</span>
                        ) : c.ia_pausada ? (
                          <SeloComEquipe />
                        ) : (
                          <span title="A Amanda está respondendo esta conversa" className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                            <Bot className="h-2.5 w-2.5 shrink-0 text-primary" aria-hidden="true" />IA
                          </span>
                        )}
                        {!encerrada(c) && aguardando(c) && (
                          <span title="O cliente mandou a última mensagem" className="rounded-full border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">aguardando</span>
                        )}
                        <EtiquetasDaConversa conversa={c} catalogo={mapa} />
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <GerenciarEtiquetas aberto={gerenciar} aoFechar={() => setGerenciar(false)} />
    </div>
  )
}
