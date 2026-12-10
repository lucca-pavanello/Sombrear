/**
 * Agente IA › Testar IA.
 *
 * A equipe conversa com a Amanda como se fosse um cliente, reinicia quando quer e marca cada resposta com
 * "Bom" ou "Corrigir" e o que estava errado. A correção vale na hora nas próximas respostas DO TESTE e fica
 * guardada como proposta pra revisão; a Amanda do WhatsApp não muda por aqui. Molde: a tela Testar IA do CRM
 * da MIP. Nada desta tela vai pra cliente, pro CRM nem pro grupo (edge function `amanda-teste`).
 */
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Info, RotateCcw, Send } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { cartao } from '@/components/shared/estilos'
import { cn } from '@/lib/utils'
import { CHAVE_CORRECOES, chamarTeste, useCorrecoes } from '@/hooks/useTestarIA'
import {
  ESTADO_INICIAL, PASSOS, SUGESTOES, conversaDoFeedback, dataDaVersao, estadoDaResposta, foiPraEquipe, msgDaResposta, turnosDe,
  type Estado, type Msg, type Nota, type Resposta,
} from '@/lib/testarIA/conversa'
import Mensagem from './Mensagem'
import CorrecoesEmUso from './Correcoes'

/** teto da conversa e da lateral: rolam por dentro e a aba cabe na tela (a mesma régua das Ligações) */
const ALTURA = 'h-[calc(100svh-13rem)] min-h-[26rem] lg:h-[calc(100svh-16rem)] lg:min-h-[28rem]'
const novaSessao = () => crypto.randomUUID()

function Digitando() {
  return (
    <div className="mt-3 flex items-center gap-1 self-start rounded-2xl rounded-bl-md border border-border bg-card px-3 py-3" role="status" aria-label="A Amanda está escrevendo">
      {[0, 150, 300].map(d => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
    </div>
  )
}

/** de que cópia do prompt e com que modelo o teste responde: dito na tela, sem jargão */
function Origem() {
  const { data } = useCorrecoes()
  const quando = dataDaVersao(data?.versao)
  if (!data?.modelo) return null
  return (
    <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
      Responde com o roteiro da Amanda{quando ? ` copiado em ${quando}` : ''} e o mesmo modelo dela ({data.modelo})
      {data.chave_do_agente ? '.' : ', pela chave do dash.'} Cliente de teste é sempre novo, sem histórico na loja.
    </p>
  )
}

export default function TestarIA() {
  const qc = useQueryClient()
  const [sessao, setSessao] = useState(novaSessao)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [estado, setEstado] = useState<Estado>(ESTADO_INICIAL)
  const [texto, setTexto] = useState('')
  const [esperando, setEsperando] = useState(false)
  const rolagem = useRef<HTMLDivElement>(null)
  // a resposta que chega depois de reiniciar não entra na conversa nova
  const sessaoAtual = useRef(sessao)
  useLayoutEffect(() => { sessaoAtual.current = sessao }, [sessao])
  useLayoutEffect(() => { const el = rolagem.current; if (el) el.scrollTop = el.scrollHeight }, [msgs, esperando])

  const comEquipe = foiPraEquipe(msgs)
  const travado = esperando || comEquipe
  const semConversa = !msgs.length && !esperando

  const reiniciar = () => { setSessao(novaSessao()); setMsgs([]); setEstado(ESTADO_INICIAL); setTexto(''); setEsperando(false) }

  const enviar = async (mensagem: string) => {
    const t = mensagem.trim()
    if (!t || travado) return
    const historico = turnosDe(msgs)
    const minha: Msg = { id: crypto.randomUUID(), autor: 'cliente', bolhas: [t] }
    setMsgs(m => [...m, minha]); setTexto(''); setEsperando(true)
    const daSessao = sessao
    try {
      const r = await chamarTeste<Resposta & Record<string, unknown>>({ acao: 'responder', sessao_id: daSessao, historico, mensagem: t, estado })
      if (daSessao !== sessaoAtual.current) return
      setMsgs(m => [...m, msgDaResposta(r, crypto.randomUUID())])
      setEstado(e => estadoDaResposta(r, e))
    } catch (e) {
      if (daSessao !== sessaoAtual.current) return
      setMsgs(m => m.map(x => (x.id === minha.id ? { ...x, erro: (e as Error).message } : x)))
    } finally {
      if (daSessao === sessaoAtual.current) setEsperando(false)
    }
  }

  const marcar = async (id: string, nota: Nota, comentario: string) => {
    const i = msgs.findIndex(m => m.id === id)
    const alvo = msgs[i]
    if (!alvo) return
    await chamarTeste({
      acao: 'feedback', sessao_id: sessao, nota, comentario,
      conversa: conversaDoFeedback(msgs, i), resposta: alvo.bolhas.join('\n') || '(não mandou mensagem)',
    })
    setMsgs(m => m.map(x => (x.id === id ? { ...x, nota } : x)))
    // a correção já vale nas próximas respostas do teste: a lista mostra
    if (nota === 'corrigir') void qc.invalidateQueries({ queryKey: CHAVE_CORRECOES })
  }

  const ideias = (classe: string) => SUGESTOES.map(s => (
    <button key={s} type="button" onClick={() => void enviar(s)} disabled={travado} className={classe}>{s}</button>
  ))

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-label="Conversa de teste" className={cn(cartao, 'flex min-h-0 flex-col overflow-hidden', ALTURA)}>
        <div className="flex shrink-0 items-center gap-3 border-b border-border/60 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">Conversa de teste</h2>
            <p className="text-xs text-muted-foreground">Nada aqui vai pra clientes, pro CRM nem pro grupo.</p>
          </div>
          <Button size="sm" variant="outline" className="max-sm:min-h-10" onClick={reiniciar} disabled={semConversa}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Reiniciar<span className="max-sm:hidden"> conversa</span>
          </Button>
        </div>
        <p role="note" className="flex shrink-0 items-start gap-2 border-b border-border/60 bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground lg:hidden">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Em cada resposta, marque <b className="text-foreground">Bom</b> ou <b className="text-foreground">Corrigir</b> e escreva o certo. A correção já vale nas próximas respostas do teste.</span>
        </p>
        <div className="contents lg:hidden"><CorrecoesEmUso /></div>

        <div ref={rolagem} role="log" aria-live="polite" tabIndex={0} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3 focus-visible:outline-none">
          {!msgs.length ? (
            <div className="m-auto grid max-w-sm gap-3 py-6 text-center">
              <p className="text-sm font-medium">Escreva como um cliente escreveria no WhatsApp</p>
              <p className="text-xs text-muted-foreground">A Amanda responde com o mesmo roteiro, as mesmas tabelas de preço e o mesmo modelo do atendimento de verdade.</p>
              <div className="grid justify-items-center gap-1.5 lg:hidden">
                {ideias('min-h-11 rounded-full border border-border bg-card px-3.5 text-sm transition-colors hover:bg-muted/40 disabled:opacity-50')}
              </div>
            </div>
          ) : msgs.map(m => <Mensagem key={m.id} m={m} marcar={marcar} />)}
          {esperando && <Digitando />}
          {comEquipe && (
            <p role="status" className="mt-4 max-w-sm self-center text-center text-xs text-muted-foreground">
              Aqui a conversa iria pra equipe e a Amanda pararia de responder. Reinicie pra testar outra.
            </p>
          )}
        </div>

        <div className="hidden shrink-0 flex-wrap items-center gap-1.5 px-3 pt-2 lg:flex">
          <span className="shrink-0 pl-1 text-xs text-muted-foreground">Ideias:</span>
          {ideias('h-8 shrink-0 whitespace-nowrap rounded-full border border-border px-3 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50')}
        </div>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void enviar(texto) }} className="flex shrink-0 items-end gap-1.5 p-3">
          <textarea rows={1} value={texto} onChange={e => setTexto(e.target.value)} disabled={comEquipe} maxLength={4000}
            placeholder={comEquipe ? 'Conversa com a equipe' : 'Mensagem'} aria-label="Mensagem"
            onKeyDown={e => {
              // Enter envia só com mouse e teclado; no celular a tecla é de quebrar linha
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
                e.preventDefault()
                void enviar(texto)
              }
            }}
            className="max-h-40 min-h-10 flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-base leading-snug outline-none transition-colors placeholder:text-muted-foreground/50 hover:border-muted-foreground/40 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 sm:text-sm" />
          <Button type="submit" loading={esperando} disabled={!texto.trim() || travado} aria-label="Enviar" title="Enviar" className="h-10 shrink-0 px-3">
            {!esperando && <Send className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </form>
      </section>

      <aside aria-label="Ajuda do teste" className={cn('hidden min-h-0 content-start gap-4 overflow-y-auto lg:grid', ALTURA)}>
        <section className={cn(cartao, 'grid gap-3 p-4')}>
          <h2 className="text-sm font-semibold">Como testar</h2>
          <ol className="grid gap-2.5">
            {PASSOS.map((p, i) => (
              <li key={p} className="flex items-start gap-2.5 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums">{i + 1}</span>
                <span className="pt-0.5">{p}</span>
              </li>
            ))}
          </ol>
          <Origem />
        </section>
        <CorrecoesEmUso aberta />
      </aside>
    </div>
  )
}
