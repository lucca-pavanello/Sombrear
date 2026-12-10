/**
 * O pedido aberto: os itens, o rodapé com instalação e total, e as ações.
 *
 * Sem botões de Fechou/Não fechou de propósito: o fechamento é todo no
 * Semanário, e o status desta tela é lido de lá (`ehVenda`). Custo e margem
 * só para o admin; clicar no item mostra a quebra "custo item a item".
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, Copy, Pencil } from 'lucide-react'

import { supabase, type Orcamento } from '@/lib/supabase'
import { cn, calcularMargem, formatCurrency } from '@/lib/utils'
import { receita } from '@/lib/analises/venda'
import { formatarTelefone } from '@/lib/acompanhar'
import type { Pedido } from '@/lib/pedidos'
import { Button } from '@/components/ui/primitives'
import { TabelaCustoItem, descricaoItem } from '@/components/orcamentos/CustoItemAItem'

const margemDe = (o: Orcamento) =>
  o.margem ?? (o.custo_tecido && o.custo_tecido > 0 ? calcularMargem(receita(o), o.custo_tecido) : null)

const pct = (m: number | null) => (m == null ? '—' : `${Math.round(m)}%`)

export default function DetalhePedido({ pedido, admin, onEditar, onCopiado }: {
  pedido: Pedido
  admin: boolean
  onEditar: (o: Orcamento) => void
  onCopiado: (telefone: string) => void
}) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [aberto, setAberto] = useState<string | null>(null)
  const [reconstruindo, setReconstruindo] = useState<string | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})

  const instalacao = pedido.itens.reduce((s, o) => s + Number(o.instalacao ?? 0), 0)
  const custo = pedido.itens.reduce((s, o) => s + Number(o.custo_tecido ?? 0), 0)
  const margem = custo > 0 ? calcularMargem(pedido.total, custo) : null
  const telefone = formatarTelefone(pedido.telefone)

  // mesma reconstrução do Semanário: o servidor só grava se reproduzir o número salvo
  async function reconstruir(id: string) {
    setReconstruindo(id)
    setErros(e => ({ ...e, [id]: '' }))
    try {
      const { data, error } = await supabase.functions.invoke('simular', { body: { acao: 'detalhar', id } })
      if (error) throw error
      if (data?.erro) { setErros(e => ({ ...e, [id]: data.erro })); return }
      await qc.invalidateQueries({ queryKey: ['orcamentos'] })
    } catch (err) {
      setErros(e => ({ ...e, [id]: err instanceof Error ? err.message : 'Não deu para reconstruir agora.' }))
    } finally {
      setReconstruindo(null)
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(telefone)
      onCopiado(telefone)
    } catch { /* sem permissão de área de transferência: nada a fazer */ }
  }

  const medida = (o: Orcamento) => (o.largura && o.altura
    ? `${String(o.largura).replace('.', ',')} × ${String(o.altura).replace('.', ',')} m`
    : '')

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ul className="divide-y divide-border/60">
        {pedido.itens.map((o) => {
          const expandido = admin && aberto === o.id
          const qtd = Number(o.quantidade) || 1
          return (
            <li key={o.id}>
              <div
                className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]',
                  admin && 'cursor-pointer transition-colors hover:bg-muted/20')}
                onClick={admin ? () => setAberto(a => (a === o.id ? null : o.id)) : undefined}
                aria-expanded={admin ? expandido : undefined}
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{o.ambiente || 'Sem ambiente'}</p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {[o.modelo, o.tecido].filter(Boolean).join(' · ') || descricaoItem(o)}
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {[medida(o), `${qtd} ${qtd === 1 ? 'peça' : 'peças'}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{formatCurrency(Number(o.valor_venda ?? 0))}</p>
                  {admin && (
                    <p className="text-xs tabular-nums text-muted-foreground">
                      custo {o.custo_tecido ? formatCurrency(Number(o.custo_tecido)) : '—'} · {pct(margemDe(o))}
                    </p>
                  )}
                </div>
                <div className="col-span-2 flex items-center justify-end gap-1 sm:col-span-1">
                  <Button variant="ghost" size="sm" aria-label={`Editar ${descricaoItem(o)}`} title="Editar item"
                    onClick={(e) => { e.stopPropagation(); onEditar(o) }}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  {admin && (
                    <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', expandido && 'rotate-180')}
                      aria-label={expandido ? 'Fechar custo item a item' : 'Ver custo item a item'} />
                  )}
                </div>
              </div>
              {expandido && (
                <div className="border-t border-border/60 bg-muted/20 px-4 py-3">
                  <TabelaCustoItem orcamento={o} contexto="item"
                    reconstruindo={reconstruindo === o.id} erro={erros[o.id]}
                    onReconstruir={() => reconstruir(o.id)} />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-col gap-3 border-t border-border bg-muted/20 px-4 py-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {telefone && (
            <Button variant="ghost" size="sm" onClick={copiar}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar telefone
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => navigate('/fechamento')}>
            Ver no Semanário
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-right text-xs tabular-nums sm:min-w-[220px]">
          {instalacao > 0 && <><dt className="text-left text-muted-foreground">Instalação</dt><dd>{formatCurrency(instalacao)}</dd></>}
          {admin && <><dt className="text-left text-muted-foreground">Custo</dt><dd>{custo > 0 ? formatCurrency(custo) : '—'}</dd></>}
          {admin && <><dt className="text-left text-muted-foreground">Margem</dt><dd>{pct(margem)}</dd></>}
          <dt className="pt-1 text-left text-sm font-semibold text-foreground">Total</dt>
          <dd className="pt-1 text-base font-bold text-foreground">{formatCurrency(pedido.total)}</dd>
        </dl>
      </div>
    </div>
  )
}
