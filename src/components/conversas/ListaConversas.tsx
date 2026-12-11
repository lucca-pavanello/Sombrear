import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Bell, BellOff, Bot, Check, Filter, Headset, MessagesSquare, Search, Settings2, X } from 'lucide-react'
import EmptyState from '@/components/shared/EmptyState'
import AvisoErro from '@/components/shared/AvisoErro'
import { useSomMensagem } from '@/lib/conversas/som'
import {
  aguardando, buscar, contarPorFiltro, encerrada, FILTROS, nomeDaConversa, passaFiltro, previaDaConversa, quandoNaLista,
  telefoneLegivel, type Conversa, type Filtro,
} from '@/lib/conversas/lista'
import { ESTILO_COR, etiquetasDaLista, passaEtiqueta } from '@/lib/conversas/etiquetas'
import { atendenteDe, escolhiveis, passaAtendente, rotuloDoAgente, type Agente, type FiltroAtendente } from '@/lib/conversas/atendentes'
import { useAgentes } from '@/hooks/useConversas'
import { cn } from '@/lib/utils'
import { EtiquetasDaConversa, GerenciarEtiquetas, useCatalogo } from './Etiquetas'
import { AvatarAgente, useMeuAgente } from './Atendente'
import Flutuante from './Flutuante'
import Trilho from './Trilho'
import { BotaoIcone, Iniciais } from './pecas'

/**
 * A coluna da esquerda no molde do WhatsApp Web e do CRM da MIP: título grande, busca, as
 * fichas de status numa fileira que rola de lado, as etiquetas noutra e as conversas. Quem
 * atende fica no menu do funil (Minhas, Ninguém, cada pessoa). Pergunta dos 5 segundos: "quem
 * está esperando resposta?" — por isso o ponto de não lida e a ficha Aguardando à vista.
 */
const DADOS = Object.fromEntries(FILTROS.map(f => [f.valor, f])) as Record<Filtro, typeof FILTROS[number]>

/** ficha de filtro: selecionada = borda e texto da marca, nunca fundo laranja */
const ficha = (ativa: boolean) => cn(
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors active:scale-[0.97]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
  ativa ? 'border-primary/60 bg-card text-primary shadow-sm' : 'border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
)

export default function ListaConversas({ conversas, carregando, erro, tentar, selecionada, selecionar, provisoria, voltarInicio }: {
  conversas: Conversa[]
  carregando: boolean
  erro: boolean
  tentar: () => void
  selecionada: number | null
  selecionar: (c: Conversa) => void
  /** banco ainda sem a migration da aba: sem encerradas e sem não lidas */
  provisoria: boolean
  /** "← Início" do dash: a aba ocupa a tela e esconde a barra de abas */
  voltarInicio?: () => void
}) {
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [escolhidas, setEscolhidas] = useState<string[]>([])
  const [quem, setQuem] = useState<FiltroAtendente>(null)
  const [menu, setMenu] = useState(false)
  const [gerenciar, setGerenciar] = useState(false)
  const funil = useRef<HTMLButtonElement>(null)
  const som = useSomMensagem()
  const { mapa } = useCatalogo()
  const at = useAgentes({ enabled: !provisoria })
  const eu = useMeuAgente(at.data?.agentes)
  const porId = useMemo(() => new Map((at.data?.agentes ?? []).map(a => [a.id, a])), [at.data])

  // sem a migration, os filtros que dependem das tabelas novas não aparecem
  const disponivel = (f: Filtro) => !provisoria || (f !== 'nao_lidas' && f !== 'encerradas')
  const doQuem = useMemo(
    () => conversas.filter(c => passaAtendente(c.conversa_id, quem, at.data, eu?.id ?? null)),
    [conversas, quem, at.data, eu])
  // os números de status contam dentro das etiquetas escolhidas; os das etiquetas, dentro do status
  const comEtiqueta = useMemo(() => doQuem.filter(c => passaEtiqueta(c, escolhidas)), [doQuem, escolhidas])
  const contagem = useMemo(() => contarPorFiltro(comEtiqueta), [comEtiqueta])
  const doStatus = useMemo(() => doQuem.filter(c => passaFiltro(c, filtro)), [doQuem, filtro])
  const fichas = useMemo(
    () => etiquetasDaLista(doStatus, mapa).filter(e => e.n > 0 || escolhidas.includes(e.nome)),
    [doStatus, mapa, escolhidas])
  const lista = useMemo(() => buscar(doStatus.filter(c => passaEtiqueta(c, escolhidas)), busca), [doStatus, escolhidas, busca])
  const alternar = (nome: string) => setEscolhidas(xs => xs.includes(nome) ? xs.filter(x => x !== nome) : [...xs, nome])
  const limpar = () => { setBusca(''); setFiltro('todas'); setEscolhidas([]); setQuem(null) }
  const filtrando = filtro !== 'todas' || escolhidas.length > 0 || quem !== null
  const rotuloQuem = quem === null ? null : quem === 'minhas' ? 'Minhas' : quem === 'ninguem' ? 'Sem atendente'
    : porId.get(quem) ? rotuloDoAgente(porId.get(quem)!) : 'Atendente'
  const opcoesQuem: { valor: Exclude<FiltroAtendente, null>; rotulo: string; agente?: Agente }[] = [
    ...(eu ? [{ valor: 'minhas' as const, rotulo: 'Minhas' }] : []),
    { valor: 'ninguem', rotulo: 'Sem atendente' },
    ...escolhiveis(at.data?.agentes ?? []).filter(a => a.id !== eu?.id).map(a => ({ valor: a.id, rotulo: rotuloDoAgente(a), agente: a })),
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 pb-2.5 pt-3">
        <div className="flex items-center gap-1 px-3">
          {voltarInicio && (
            <button
              type="button" onClick={voltarInicio} title="Voltar ao início do dash"
              className="-ml-1 inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />Início
            </button>
          )}
          {voltarInicio && <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />}
          <h2 className="font-display text-xl font-bold tracking-tight">Conversas</h2>
          <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{contagem.todas}</span>
          <BotaoIcone
            rotulo={som.ligado ? 'Som de mensagem nova ligado. Clique para desligar.' : 'Som de mensagem nova desligado. Clique para ligar.'}
            ativo={som.ligado} onClick={som.trocar} className="ml-auto h-8 w-8"
          >
            {som.ligado ? <Bell className="h-4 w-4" aria-hidden="true" /> : <BellOff className="h-4 w-4" aria-hidden="true" />}
          </BotaoIcone>
          {!provisoria && (
            <BotaoIcone rotulo="Criar, pintar e apagar etiquetas" onClick={() => setGerenciar(true)} className="h-8 w-8">
              <Settings2 className="h-4 w-4" aria-hidden="true" />
            </BotaoIcone>
          )}
        </div>

        <div className="flex items-center gap-2 px-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" aria-hidden="true" />
            <input
              type="search" value={busca} onChange={e => setBusca(e.target.value)}
              placeholder="Buscar nome ou telefone" aria-label="Buscar conversa"
              className="h-10 w-full rounded-full border border-border bg-muted/40 pl-10 pr-9 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-muted-foreground/40 focus:border-primary focus:bg-background focus:ring-2 focus:ring-primary/15 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {busca && (
              <button type="button" onClick={() => setBusca('')} title="Limpar busca" aria-label="Limpar busca"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {!provisoria && (
            <BotaoIcone
              ref={funil} rotulo={rotuloQuem ? `Quem atende: ${rotuloQuem}` : 'Filtrar por quem atende'}
              ativo={quem !== null || menu} aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(m => !m)}
              className={cn('relative h-10 w-10 rounded-full border', quem !== null ? 'border-primary/60' : 'border-border')}
            >
              <Filter className="h-4 w-4" aria-hidden="true" />
              {quem !== null && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" aria-hidden="true" />}
            </BotaoIcone>
          )}
          <Flutuante ancora={funil} aberto={menu} fechar={() => setMenu(false)} rotulo="Quem atende" largura={240}>
            <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Quem atende</p>
            {at.isError && !at.data ? (
              <p className="px-2 py-2 text-xs text-muted-foreground">Não deu para ler os atendentes agora.</p>
            ) : at.data && !at.data.atribuidas ? (
              <p className="px-2 py-2 text-xs text-muted-foreground">O Chatwoot não respondeu quem atende cada conversa. Tente daqui a pouco.</p>
            ) : (
              [{ valor: null, rotulo: 'Todos' } as { valor: FiltroAtendente; rotulo: string; agente?: Agente }, ...opcoesQuem].map(o => (
                <button
                  key={String(o.valor)} type="button" role="menuitemradio" aria-checked={quem === o.valor}
                  onClick={() => { setQuem(o.valor); setMenu(false) }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  {o.agente ? <AvatarAgente agente={o.agente} className="h-5 w-5 text-[10px]" /> : <span className="h-5 w-5 shrink-0" aria-hidden="true" />}
                  <span className="min-w-0 flex-1 truncate">{o.rotulo}</span>
                  <Check className={cn('h-3.5 w-3.5 shrink-0 text-primary', quem !== o.valor && 'invisible')} aria-hidden="true" />
                </button>
              ))
            )}
          </Flutuante>
        </div>

        <Trilho rotulo="Filtrar conversas">
          {FILTROS.map(f => f.valor).filter(disponivel).map(v => (
            <button key={v} type="button" aria-pressed={filtro === v} title={DADOS[v].titulo} onClick={() => setFiltro(v)} className={ficha(filtro === v)}>
              {v === 'ia' && <Bot className="h-3.5 w-3.5" aria-hidden="true" />}
              {v === 'humano' && <Headset className="h-3.5 w-3.5" aria-hidden="true" />}
              {DADOS[v].rotulo}
              {contagem[v] > 0 && <span className="tabular-nums opacity-70">{contagem[v]}</span>}
            </button>
          ))}
          {quem !== null && (
            <button type="button" onClick={() => setQuem(null)} aria-label={`Tirar o filtro ${rotuloQuem}`} className={cn(ficha(true), 'pr-2')}>
              {rotuloQuem}<X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </Trilho>

        {!provisoria && fichas.length > 0 && (
          <Trilho rotulo="Filtrar por etiqueta">
            {fichas.map(e => {
              const marcada = escolhidas.includes(e.nome)
              return (
                <button
                  key={e.nome} type="button" aria-pressed={marcada} onClick={() => alternar(e.nome)}
                  className={cn(
                    'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors active:scale-[0.97]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                    marcada ? ESTILO_COR[e.cor].pilula : 'border-transparent bg-muted/50 text-foreground/75 hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', ESTILO_COR[e.cor].ponto)} aria-hidden="true" />
                  {e.rotulo}
                  <span className="tabular-nums opacity-60">{e.n}</span>
                  {marcada && <X className="h-3 w-3" aria-hidden="true" />}
                </button>
              )
            })}
          </Trilho>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto border-t border-border">
        {carregando ? (
          <ul aria-busy="true" aria-label="Carregando conversas">
            {[0, 1, 2, 3, 4, 5].map(i => (
              <li key={i} className="flex items-center gap-3 px-3 py-3">
                <div className="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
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
            {lista.map(c => (
              <ItemConversa
                key={c.conversa_id} c={c} ativa={c.conversa_id === selecionada} selecionar={selecionar}
                atendente={porId.get(atendenteDe(c.conversa_id, at.data) ?? -1) ?? null} catalogo={mapa}
              />
            ))}
          </ul>
        )}
      </div>
      <GerenciarEtiquetas aberto={gerenciar} aoFechar={() => setGerenciar(false)} />
    </div>
  )
}

/** uma linha, como no WhatsApp: a divisória começa depois da foto */
function ItemConversa({ c, ativa, selecionar, atendente, catalogo }: {
  c: Conversa
  ativa: boolean
  selecionar: (c: Conversa) => void
  atendente: Agente | null
  catalogo: Parameters<typeof EtiquetasDaConversa>[0]['catalogo']
}) {
  const nome = nomeDaConversa(c)
  return (
    <li>
      <button
        type="button" onClick={() => selecionar(c)} aria-current={ativa ? 'true' : undefined}
        className={cn(
          'flex w-full items-center gap-3 pl-3 text-left transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
          ativa ? 'bg-muted/80' : 'hover:bg-muted/40',
        )}
      >
        <Iniciais nome={nome} className="h-11 w-11 text-sm" />
        <span className="min-w-0 flex-1 border-b border-border/60 py-3 pr-3">
          <span className="flex items-baseline gap-2">
            <span className={cn('truncate text-[15px]', c.nao_lida ? 'font-bold text-foreground' : 'font-semibold text-foreground/90')}>{nome}</span>
            <span className={cn('ml-auto shrink-0 text-[11px] tabular-nums', c.nao_lida ? 'font-semibold text-primary' : 'text-muted-foreground')}>
              {quandoNaLista(c.ultima_mensagem_em)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cn('truncate text-[13px]', c.nao_lida ? 'font-medium text-foreground/85' : 'text-muted-foreground')}>{previaDaConversa(c)}</span>
            {c.nao_lida && <span className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-primary" role="img" aria-label="Não lida" />}
          </span>
          <span className="mt-1.5 flex items-center gap-1.5">
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {c.nome && <span className="text-[11px] tabular-nums text-muted-foreground">{telefoneLegivel(c.telefone)}</span>}
              {encerrada(c) ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">encerrada</span>
              ) : c.ia_pausada ? (
                <span title="A IA está pausada: quem responde é a equipe" className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  <Headset className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />com a equipe
                </span>
              ) : (
                <span title="A Amanda está respondendo esta conversa" className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  <Bot className="h-2.5 w-2.5 shrink-0 text-primary" aria-hidden="true" />IA
                </span>
              )}
              {!encerrada(c) && aguardando(c) && (
                <span title="O cliente mandou a última mensagem" className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">aguardando</span>
              )}
              <EtiquetasDaConversa conversa={c} catalogo={catalogo} />
            </span>
            {atendente && (
              <span title={`Atendente: ${rotuloDoAgente(atendente)}`} className="inline-flex max-w-[7rem] shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <AvatarAgente agente={atendente} />
                <span className="truncate">{rotuloDoAgente(atendente)}</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  )
}
