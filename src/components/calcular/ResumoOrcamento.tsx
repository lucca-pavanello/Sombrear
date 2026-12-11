import type { ReactNode } from 'react'
import { Send } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/primitives'
import {
  subtotalAmbiente, type LinhaResumo, type ResumoAmbiente, type TotaisResumo,
} from '@/lib/orcamentoCompleto'

const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const num = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * "Quanto está dando?" — o total do orçamento, o subtotal de cada ambiente e o
 * botão de gerar. É o mesmo componente na coluna lateral (desktop) e na gaveta
 * do celular.
 */
export default function ResumoOrcamento({
  porAmbiente, total, falta, enviando, enviado, formId, aoCorrigir, children, className,
}: {
  porAmbiente: ResumoAmbiente[]
  total: TotaisResumo
  /** o que impede gerar (1ª mensagem da validação); null = pode gerar */
  falta: string | null
  enviando: boolean
  enviado: boolean
  /** o botão pode estar fora do <form> (gaveta do celular abre num portal) */
  formId: string
  aoCorrigir: (c: NonNullable<LinhaResumo['correcao']>) => void
  /** faixa extra abaixo do botão (contagem para limpar o formulário) */
  children?: ReactNode
  className?: string
}) {
  const comLinhas = porAmbiente.filter(a => a.linhas.length > 0)
  const temValor = total.total > 0

  return (
    <div className={className}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/65">Total</p>
      <p className={cn(
        'mt-1 font-display text-3xl font-bold tabular-nums text-foreground transition-opacity duration-200',
        total.calculando && 'opacity-60',
      )}>
        {temValor
          ? <>{total.parcial && <span className="mr-1.5 font-sans text-sm font-medium text-muted-foreground">a partir de</span>}{brl(total.total)}</>
          : <span className="text-foreground/30">R$ —</span>}
      </p>
      {/* a linha existe sempre, para o total não empurrar o resto quando o valor chega */}
      <p className="mt-0.5 min-h-5 text-sm tabular-nums text-muted-foreground">
        {temValor
          ? <>4x de {num(total.total / 4)} · à vista {num(total.avista)}</>
          : 'Preencha um ambiente e o valor aparece aqui.'}
      </p>

      {comLinhas.length > 0 && (
        <ul className="mt-4 space-y-3 border-t border-border pt-4">
          {comLinhas.map(a => {
            const sub = subtotalAmbiente(a)
            const calculando = a.linhas.some(l => l.calculando)
            return (
              <li key={a.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold text-foreground">{a.nome}</span>
                  <span className={cn('shrink-0 text-sm tabular-nums', sub != null ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                    {calculando ? 'calculando…' : sub != null ? num(sub) : '—'}
                  </span>
                </div>
                {a.linhas.map((l, k) => (
                  <div key={k} className="mt-1">
                    <p className="truncate text-xs text-muted-foreground" title={l.descricao}>{l.descricao}</p>
                    {l.aviso && (
                      <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                        {l.aviso}
                        {l.correcao && (
                          <button type="button" onClick={() => aoCorrigir(l.correcao!)}
                            className="mt-0.5 block rounded font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                            {l.correcao.tipo === 'branca' ? 'Cotar com ferragem branca' : 'Tentar de novo'}
                          </button>
                        )}
                      </p>
                    )}
                  </div>
                ))}
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-4 text-xs tabular-nums text-muted-foreground">
        {porAmbiente.length} {porAmbiente.length === 1 ? 'ambiente' : 'ambientes'}
        {total.pecas > 0 && <> · {total.pecas} {total.pecas === 1 ? 'peça' : 'peças'}</>}
      </p>

      <Button type="submit" form={formId} variant="brand" size="lg" fullWidth className="mt-3"
        loading={enviando} disabled={enviado || falta != null}>
        {!enviando && <Send className="h-4 w-4" aria-hidden="true" />}
        {enviando ? 'Gerando…' : enviado ? 'Orçamento gerado' : 'Gerar orçamento'}
      </Button>
      {falta && !enviado && <p className="mt-2 text-xs text-foreground/65">Falta: {falta}</p>}
      {children}

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Estimativa pelo mesmo cálculo do Preço na hora, sem instalação. O valor oficial é o do orçamento gerado.
      </p>
    </div>
  )
}
