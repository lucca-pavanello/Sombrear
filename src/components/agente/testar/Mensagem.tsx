/**
 * Uma fala da conversa de teste: as bolhas, o que a Amanda faria além de escrever e, nas respostas dela,
 * o Bom / Corrigir.
 */
import { useState } from 'react'
import { AlertCircle, Bot, Pencil, ThumbsUp, Zap } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { fraseDaAcao, type Msg, type Nota } from '@/lib/testarIA/conversa'

type Marcar = (id: string, nota: Nota, comentario: string) => Promise<void>

const CAMPO = 'w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-base leading-snug outline-none transition-colors placeholder:text-muted-foreground/50 hover:border-muted-foreground/40 focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-sm'

function Avaliar({ m, marcar }: { m: Msg; marcar: Marcar }) {
  const [abrindo, setAbrindo] = useState(false)
  const [comentario, setComentario] = useState('')
  const [estado, setEstado] = useState<'livre' | 'enviando' | 'erro'>('livre')
  if (m.nota) {
    return (
      <p role="status" className="mt-1 px-1 text-xs text-muted-foreground">
        {m.nota === 'bom' ? 'Marcada como boa.'
          : m.fixa ? 'Correção anotada pra revisão.'
            : 'Correção anotada: ela já vale nas próximas respostas do teste. Reinicie a conversa pra conferir.'}
      </p>
    )
  }
  const mandar = async (nota: Nota) => {
    setEstado('enviando')
    try { await marcar(m.id, nota, comentario.trim()); setEstado('livre') } catch { setEstado('erro') }
  }
  return (
    <div className="mt-1 grid w-full grid-cols-[minmax(0,1fr)] gap-1.5">
      {!abrindo ? (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" className="max-sm:min-h-10" loading={estado === 'enviando'} onClick={() => void mandar('bom')}>
            {estado !== 'enviando' && <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />}Bom
          </Button>
          <Button size="sm" variant="outline" className="max-sm:min-h-10" onClick={() => setAbrindo(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />Corrigir
          </Button>
        </div>
      ) : (
        <div className="grid w-[min(26rem,80vw)] max-w-full gap-1.5">
          <textarea autoFocus rows={3} value={comentario} onChange={e => setComentario(e.target.value)} maxLength={2000}
            placeholder="O que está errado e qual seria o certo?" aria-label="Correção" className={CAMPO} />
          <div className="flex gap-1.5">
            <Button size="sm" className="max-sm:min-h-10" loading={estado === 'enviando'} disabled={!comentario.trim()} onClick={() => void mandar('corrigir')}>Enviar correção</Button>
            <Button size="sm" variant="ghost" className="max-sm:min-h-10" onClick={() => { setAbrindo(false); setComentario('') }}>Cancelar</Button>
          </div>
        </div>
      )}
      {estado === 'erro' && <p role="alert" className="text-xs text-destructive">Não deu pra enviar. Tente de novo.</p>}
    </div>
  )
}

export default function Mensagem({ m, marcar }: { m: Msg; marcar: Marcar }) {
  const voce = m.autor === 'cliente'
  // a foto do modelo entra antes da última bolha, como chega no WhatsApp
  const corte = m.imagens?.length ? Math.max(0, m.bolhas.length - 1) : m.bolhas.length
  const bolha = (b: string, i: number) => (
    <div key={i} className={cn(
      'whitespace-pre-wrap break-words rounded-2xl border px-3 py-2 text-sm leading-relaxed',
      voce ? 'rounded-br-md border-transparent bg-muted text-foreground' : 'rounded-bl-md border-border bg-card',
      m.erro && 'border-destructive/50',
    )}>{b}</div>
  )
  return (
    <div className={cn('mt-3 flex max-w-[min(85%,34rem)] flex-col gap-1', voce ? 'items-end self-end' : 'items-start self-start')}>
      <span className="flex items-center gap-1 px-1 text-[11px] font-semibold text-muted-foreground">
        {voce ? 'Você (como cliente)' : <><Bot className="h-3 w-3 text-primary" aria-hidden="true" /> Amanda (teste)</>}
      </span>
      {!voce && !m.bolhas.length && <p className="px-1 text-xs italic text-muted-foreground">A Amanda não mandou mensagem.</p>}
      {m.bolhas.slice(0, corte).map(bolha)}
      {m.imagens?.map((src, i) => (
        <a key={`img${i}`} href={src} target="_blank" rel="noopener noreferrer" aria-label="Abrir a imagem em outra aba"
          className="block rounded-2xl rounded-bl-md border border-border bg-card p-1 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
          <img src={src} alt="Foto de referência que a Amanda enviaria" loading="lazy" className="block w-[min(17.5rem,70vw)] rounded-xl bg-muted" />
        </a>
      ))}
      {m.bolhas.slice(corte).map((b, i) => bolha(b, corte + i))}
      {(m.acoes ?? []).map((a, i) => (
        <p key={i} className="flex items-start gap-1.5 rounded-lg border border-border/70 px-2 py-1 text-xs text-muted-foreground">
          <Zap className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /><span>{fraseDaAcao(a)}.</span>
        </p>
      ))}
      {m.erro && (
        <p role="alert" className="flex items-start gap-1 px-1 text-xs text-destructive">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />{m.erro}
        </p>
      )}
      {!voce && <Avaliar m={m} marcar={marcar} />}
    </div>
  )
}
