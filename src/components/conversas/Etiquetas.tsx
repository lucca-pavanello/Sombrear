import { useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Bot, Check, Pencil, Plus, Search, Settings2, Tag, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { useApagarEtiqueta, useConversas, useEtiquetar, useEtiquetas, useSalvarEtiqueta } from '@/hooks/useConversas'
import { campoBusca, campoCompacto } from '@/components/shared/estilos'
import {
  CORES, DA_AMANDA, ESTILO_COR, etiquetaDe, etiquetasDaLista, etiquetasVisiveis, limparRotulo, nomeDaEtiqueta, recusaDaNova,
  type Cor, type Etiqueta,
} from '@/lib/conversas/etiquetas'
import type { Conversa } from '@/lib/conversas/lista'
import { cn } from '@/lib/utils'
import Flutuante from './Flutuante'
import { BotaoIcone, OVERLAY } from './pecas'

/**
 * Etiquetas da aba Conversas: a pílula, o "Etiquetar conversa" (como o do WhatsApp Business:
 * marca e desmarca, cria na hora) e a tela de gerenciar (criar, cor, nome, apagar), no molde da
 * `Etiquetas.tsx` do CRM da MIP. As da Amanda aparecem e filtram, mas ficam travadas: ela põe e
 * tira sozinha a cada resposta.
 */

/** o catálogo como Map, para `etiquetaDe` */
export function useCatalogo() {
  const q = useEtiquetas()
  const mapa = useMemo(() => new Map((q.data ?? []).map(e => [e.nome, e])), [q.data])
  return { ...q, mapa }
}

export function PilulaEtiqueta({ etiqueta, className, children }: { etiqueta: Etiqueta; className?: string; children?: React.ReactNode }) {
  const amanda = DA_AMANDA.has(etiqueta.nome)
  return (
    <span
      title={amanda ? `${etiqueta.rotulo} (a Amanda põe e tira sozinha)` : etiqueta.rotulo}
      className={cn('inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none', ESTILO_COR[etiqueta.cor].pilula, className)}
    >
      {amanda ? <Bot className="h-2.5 w-2.5 shrink-0" aria-hidden="true" /> : <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', ESTILO_COR[etiqueta.cor].ponto)} aria-hidden="true" />}
      <span className="truncate">{etiqueta.rotulo}</span>
      {children}
    </span>
  )
}

/** as da conversa, numa linha: até `max` e um "+N" */
export function EtiquetasDaConversa({ conversa, catalogo, max = 2 }: { conversa: Pick<Conversa, 'etiquetas'>; catalogo: ReadonlyMap<string, Etiqueta>; max?: number }) {
  const nomes = etiquetasVisiveis(conversa)
  if (!nomes.length) return null
  const resto = nomes.length - max
  return (
    <>
      {nomes.slice(0, max).map(n => <PilulaEtiqueta key={n} etiqueta={etiquetaDe(n, catalogo)} className="max-w-[9rem]" />)}
      {resto > 0 && <span className="text-[10px] font-bold text-muted-foreground" title={nomes.slice(max).map(n => etiquetaDe(n, catalogo).rotulo).join(', ')}>+{resto}</span>}
    </>
  )
}

function Bolinhas({ cor, escolher, rotulo }: { cor: Cor; escolher: (c: Cor) => void; rotulo: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={rotulo}>
      {CORES.map(c => (
        <button
          key={c} type="button" role="radio" aria-checked={cor === c} aria-label={ESTILO_COR[c].nome} title={ESTILO_COR[c].nome}
          onClick={() => escolher(c)}
          className={cn('h-5 w-5 rounded-full ring-offset-2 ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60', ESTILO_COR[c].ponto, cor === c && 'ring-2 ring-foreground')}
        />
      ))}
    </div>
  )
}

/**
 * O botão de etiqueta do cabeçalho do chat. Abre a lista: clicar marca ou desmarca na hora;
 * escrever um nome novo e Enter cria e já põe. Embaixo, "Gerenciar etiquetas".
 */
export function EtiquetarConversa({ conversa, desativado }: { conversa: Conversa; desativado?: boolean }) {
  const botao = useRef<HTMLButtonElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const [aberto, setAberto] = useState(false)
  const [gerenciar, setGerenciar] = useState(false)
  const [texto, setTexto] = useState('')
  const { mapa } = useCatalogo()
  const etiquetar = useEtiquetar()
  const salvar = useSalvarEtiqueta()
  const [erro, setErro] = useState<string | null>(null)

  const dela = new Set(etiquetasVisiveis(conversa))
  // as da equipe (catálogo + as que a conversa tem e o catálogo não), sem as da Amanda
  const todas = etiquetasDaLista([conversa], mapa).filter(e => !DA_AMANDA.has(e.nome))
  const q = texto.trim().toLowerCase()
  const visiveis = q ? todas.filter(e => e.rotulo.toLowerCase().includes(q) || e.nome.includes(nomeDaEtiqueta(q) ?? q)) : todas
  const recusa = q ? recusaDaNova(texto, mapa) : null
  const daAmanda = [...dela].filter(n => DA_AMANDA.has(n))

  const trocar = (nome: string, por: boolean) => {
    setErro(null)
    etiquetar.mutate({ conversaId: conversa.conversa_id, nome, por }, { onError: e => setErro(e.message) })
  }
  const criar = () => {
    const rotulo = limparRotulo(texto)
    const nome = rotulo && nomeDaEtiqueta(rotulo)
    if (!rotulo || !nome || recusa) return
    salvar.mutate({ nome, rotulo, cor: CORES[(mapa.size % (CORES.length - 1)) + 1] }, {
      onSuccess: () => { trocar(nome, true); setTexto('') },
      onError: e => setErro(e.message),
    })
  }

  return (
    <>
      <BotaoIcone
        ref={botao} rotulo={dela.size ? `Etiquetas: ${[...dela].map(n => etiquetaDe(n, mapa).rotulo).join(', ')}` : 'Etiquetar conversa'}
        ativo={aberto || dela.size > 0} disabled={desativado} aria-haspopup="dialog" aria-expanded={aberto}
        onClick={() => { setAberto(a => !a); requestAnimationFrame(() => campo.current?.focus()) }}
      >
        <Tag className="h-4 w-4" aria-hidden="true" />
      </BotaoIcone>
      <Flutuante ancora={botao} aberto={aberto} fechar={() => { setAberto(false); setTexto(''); setErro(null) }} rotulo="Etiquetar conversa" largura={272}>
        <p className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Etiquetar conversa</p>
        <div className="relative px-1 pb-1.5">
          <Search className="pointer-events-none absolute left-3.5 top-[17px] h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" aria-hidden="true" />
          <input
            ref={campo} value={texto} onChange={e => setTexto(e.target.value)} maxLength={40}
            onKeyDown={e => { if (e.key === 'Enter' && q && !visiveis.length) { e.preventDefault(); criar() } }}
            placeholder="Buscar ou criar etiqueta" aria-label="Buscar ou criar etiqueta"
            className={cn(campoBusca, 'h-9 py-1.5 pl-8 text-[13px]')}
          />
        </div>
        {erro && <p role="alert" className="mx-1 mb-1.5 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive">{erro}</p>}
        <ul className="max-h-64 overflow-y-auto">
          {visiveis.map(e => {
            const marcada = dela.has(e.nome)
            return (
              <li key={e.nome}>
                <button
                  type="button" role="menuitemcheckbox" aria-checked={marcada} onClick={() => trocar(e.nome, !marcada)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', ESTILO_COR[e.cor].ponto)} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">{e.rotulo}</span>
                  <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', marcada ? 'border-primary bg-primary text-primary-foreground' : 'border-border')} aria-hidden="true">
                    {marcada && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {q && !todas.some(e => e.nome === nomeDaEtiqueta(texto)) && (
          recusa ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">{recusa}</p>
          ) : (
            <button type="button" onClick={criar} disabled={salvar.isPending}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] text-primary transition-colors hover:bg-primary/5 disabled:opacity-50">
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Criar <b className="font-semibold">{limparRotulo(texto)}</b></span>
            </button>
          )
        )}
        {!q && !todas.length && <p className="px-2 py-2 text-xs text-muted-foreground">Nenhuma etiqueta ainda. Escreva um nome acima para criar.</p>}
        {daAmanda.length > 0 && (
          <div className="mt-1 border-t border-border px-2 pb-1 pt-2">
            <p className="mb-1.5 flex items-center gap-1 text-[11px] text-muted-foreground"><Bot className="h-3 w-3" aria-hidden="true" />Da Amanda (ela põe e tira sozinha)</p>
            <div className="flex flex-wrap gap-1">{daAmanda.map(n => <PilulaEtiqueta key={n} etiqueta={etiquetaDe(n, mapa)} />)}</div>
          </div>
        )}
        <div className="mt-1 border-t border-border pt-1">
          <button type="button" onClick={() => { setAberto(false); setGerenciar(true) }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Gerenciar etiquetas
          </button>
        </div>
      </Flutuante>
      <GerenciarEtiquetas aberto={gerenciar} aoFechar={() => setGerenciar(false)} />
    </>
  )
}

/**
 * Gerenciar: criar sem pôr em ninguém, mudar cor e nome (o nome que aparece; a etiqueta no
 * Chatwoot continua a mesma) e apagar de todas as conversas. As da Amanda: só cor e nome.
 */
export function GerenciarEtiquetas({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { mapa, isLoading } = useCatalogo()
  // a mesma consulta da lista (cache do React Query): conta em quantas conversas cada uma está
  const conversas = useConversas({ enabled: aberto }).data?.conversas ?? []
  const salvar = useSalvarEtiqueta()
  const apagar = useApagarEtiqueta()
  const [falhou, setFalhou] = useState<string | null>(null)
  const [nova, setNova] = useState('')
  const [corNova, setCorNova] = useState<Cor>('azul')
  const [editando, setEditando] = useState<string | null>(null)
  const [nomeEditado, setNomeEditado] = useState('')
  const [apagando, setApagando] = useState<string | null>(null)
  const [pintando, setPintando] = useState<string | null>(null)

  const lista = etiquetasDaLista(conversas, mapa)
  const recusa = nova.trim() ? recusaDaNova(nova, mapa) : null
  const erro = (e: Error) => setFalhou(e.message)

  const criar = () => {
    const rotulo = limparRotulo(nova)
    const nome = rotulo && nomeDaEtiqueta(rotulo)
    if (!rotulo || !nome || recusa) return
    salvar.mutate({ nome, rotulo, cor: corNova }, { onSuccess: () => setNova(''), onError: erro })
  }
  const renomear = (e: Etiqueta) => {
    const rotulo = limparRotulo(nomeEditado)
    setEditando(null)
    if (rotulo && rotulo !== e.rotulo) salvar.mutate({ ...e, rotulo }, { onError: erro })
  }

  return (
    <Dialog.Root open={aberto} onOpenChange={a => { if (!a) { aoFechar(); setEditando(null); setApagando(null); setPintando(null); setFalhou(null) } }}>
      <Dialog.Portal>
        <Dialog.Overlay className={OVERLAY} />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[70] flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border bg-card shadow-2xl outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <Tag className="h-4 w-4 text-primary" aria-hidden="true" />
            <Dialog.Title className="flex-1 font-display text-base font-semibold">Etiquetas</Dialog.Title>
            <Dialog.Close asChild><BotaoIcone rotulo="Fechar"><X className="h-4 w-4" aria-hidden="true" /></BotaoIcone></Dialog.Close>
          </div>

          <form className="space-y-2 border-b border-border px-5 py-4" onSubmit={e => { e.preventDefault(); criar() }}>
            <div className="flex items-center gap-2">
              <input
                value={nova} onChange={e => setNova(e.target.value)} maxLength={40} aria-invalid={!!recusa}
                placeholder="Nova etiqueta. Ex.: Cliente VIP" aria-label="Nome da etiqueta nova"
                className={cn(campoCompacto, 'h-9 flex-1')}
              />
              <Button type="submit" size="sm" disabled={!limparRotulo(nova) || !!recusa} loading={salvar.isPending && !!nova.trim()}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />Criar
              </Button>
            </div>
            <Bolinhas cor={corNova} escolher={setCorNova} rotulo="Cor da etiqueta nova" />
            {recusa && <p role="alert" className="text-xs text-destructive">{recusa}</p>}
            {falhou && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">{falhou}</p>}
          </form>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {isLoading ? (
              <div className="space-y-2 p-3" aria-busy="true">{[60, 80, 45].map(w => <div key={w} style={{ width: `${w}%` }} className="h-4 rounded skeleton-shimmer" />)}</div>
            ) : !lista.length ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhuma etiqueta ainda. Crie a primeira acima e ponha nas conversas pelo botão de etiqueta do chat.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {lista.map(e => {
                  const amanda = DA_AMANDA.has(e.nome)
                  return (
                    <li key={e.nome} className={cn('px-3 py-2', apagando === e.nome && 'rounded-lg bg-destructive/5')}>
                      {editando === e.nome ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={nomeEditado} onChange={x => setNomeEditado(x.target.value)} autoFocus maxLength={40}
                            onKeyDown={x => { if (x.key === 'Enter') renomear(e); if (x.key === 'Escape') { x.stopPropagation(); setEditando(null) } }}
                            aria-label={`Novo nome de ${e.rotulo}`} className={cn(campoCompacto, 'h-8 flex-1')}
                          />
                          <BotaoIcone rotulo="Salvar o nome" onClick={() => renomear(e)} className="h-8 w-8"><Check className="h-4 w-4" aria-hidden="true" /></BotaoIcone>
                          <BotaoIcone rotulo="Desistir" onClick={() => setEditando(null)} className="h-8 w-8"><X className="h-4 w-4" aria-hidden="true" /></BotaoIcone>
                        </div>
                      ) : apagando === e.nome ? (
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 text-sm">
                            Apagar <b className="font-semibold">{e.rotulo}</b>{e.n > 0 ? ` de ${e.n} ${e.n === 1 ? 'conversa' : 'conversas'}` : ''}?
                          </p>
                          <Button variant="outline" size="sm" onClick={() => setApagando(null)} disabled={apagar.isPending}>Não</Button>
                          <Button variant="destructive" size="sm" loading={apagar.isPending}
                            onClick={() => apagar.mutate(e.nome, {
                              onSuccess: () => { setApagando(null); setFalhou(null) },
                              onError: erro,
                            })}>
                            Apagar
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="min-w-0 max-w-[55%]"><PilulaEtiqueta etiqueta={e} className="py-1 text-[11px]" /></span>
                          <span className="min-w-0 flex-1 truncate text-xs tabular-nums text-muted-foreground">
                            {e.n > 0 ? `${e.n} ${e.n === 1 ? 'conversa' : 'conversas'}` : 'nenhuma conversa'}
                          </span>
                          <BotaoIcone rotulo={`Cor de ${e.rotulo}`} ativo={pintando === e.nome} onClick={() => setPintando(p => (p === e.nome ? null : e.nome))} className="h-8 w-8">
                            <span className={cn('h-3.5 w-3.5 rounded-full', ESTILO_COR[e.cor].ponto)} aria-hidden="true" />
                          </BotaoIcone>
                          <BotaoIcone rotulo={`Renomear ${e.rotulo}`} onClick={() => { setEditando(e.nome); setNomeEditado(e.rotulo); setApagando(null) }} className="h-8 w-8">
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </BotaoIcone>
                          {amanda ? (
                            <span title="A Amanda põe e tira esta etiqueta sozinha" className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground/60"><Bot className="h-3.5 w-3.5" aria-hidden="true" /></span>
                          ) : (
                            <BotaoIcone rotulo={`Apagar ${e.rotulo}`} onClick={() => { setApagando(e.nome); setEditando(null) }} className="h-8 w-8 hover:text-destructive">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </BotaoIcone>
                          )}
                        </div>
                      )}
                      {pintando === e.nome && editando !== e.nome && apagando !== e.nome && (
                        <div className="pb-1 pt-2.5">
                          <Bolinhas cor={e.cor} rotulo={`Cor de ${e.rotulo}`} escolher={cor => salvar.mutate({ nome: e.nome, rotulo: e.rotulo, cor }, { onError: erro })} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <p className="border-t border-border px-5 py-3 text-[11px] leading-relaxed text-muted-foreground">
            Renomear muda só o nome que aparece. Apagar tira a etiqueta de todas as conversas. As com <Bot className="inline h-3 w-3 align-[-2px]" aria-label="ícone da Amanda" /> são da Amanda: ela põe e tira sozinha conforme o atendimento.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
