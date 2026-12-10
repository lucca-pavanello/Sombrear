/**
 * O pedido aberto: os itens, o rodapé com instalação e total, e as ações.
 *
 * Sem botões de Fechou/Não fechou de propósito: o fechamento é todo no
 * Semanário, e o status desta tela é lido de lá (`ehVenda`). Custo e margem
 * só para o admin; clicar no item mostra a quebra "custo item a item".
 */
import { Fragment, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, Copy, Pencil } from 'lucide-react'

import { supabase, type Orcamento } from '@/lib/supabase'
import { cn, calcularMargem, formatCurrency } from '@/lib/utils'
import { receita } from '@/lib/analises/venda'
import { formatarTelefone } from '@/lib/acompanhar'
import type { Pedido } from '@/lib/pedidos'
import { Button } from '@/components/ui/primitives'
import { tabela } from '@/components/shared/estilos'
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

  const colunas = admin ? 7 : 5

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3 sm:p-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className={tabela.theadRow}>
              <th className={cn(tabela.th, 'text-center')}>Ambiente</th>
              <th className={cn(tabela.th, 'text-center')}>Item</th>
              <th className={cn(tabela.th, 'text-center')}>Qtd</th>
              <th className={cn(tabela.th, 'text-center')}>Valor</th>
              {admin && <th className={cn(tabela.th, 'text-center')}>Custo</th>}
              {admin && <th className={cn(tabela.th, 'text-center')}>Margem</th>}
              <th className={cn(tabela.th, 'w-10')}><span className="sr-only">Editar</span></th>
            </tr>
          </thead>
          <tbody>
            {pedido.itens.map((o) => {
              const expandido = admin && aberto === o.id
              return (
                <Fragment key={o.id}>
                  <tr
                    className={cn(tabela.tr, admin && 'cursor-pointer')}
                    onClick={admin ? () => setAberto(a => (a === o.id ? null : o.id)) : undefined}
                    aria-expanded={admin ? expandido : undefined}
                  >
                    <td className={cn(tabela.tdApagado, 'text-center')}>{o.ambiente || '—'}</td>
                    <td className={cn(tabela.td, 'text-center')}>
                      <span className="inline-flex items-center gap-1.5">
                        {admin && <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200', expandido && 'rotate-180')} aria-hidden="true" />}
                        {descricaoItem(o)}
                      </span>
                    </td>
                    <td className={cn(tabela.td, 'text-center tabular-nums')}>{o.quantidade}</td>
                    <td className={cn(tabela.td, 'text-center tabular-nums')}>{formatCurrency(Number(o.valor_venda ?? 0))}</td>
                    {admin && <td className={cn(tabela.td, 'text-center tabular-nums text-foreground/75')}>{o.custo_tecido ? formatCurrency(Number(o.custo_tecido)) : '—'}</td>}
                    {admin && <td className={cn(tabela.td, 'text-center tabular-nums text-foreground/75')}>{pct(margemDe(o))}</td>}
                    <td className="px-2 py-2 text-center">
                      <Button variant="ghost" size="sm" aria-label={`Editar ${descricaoItem(o)}`} title="Editar item"
                        onClick={(e) => { e.stopPropagation(); onEditar(o) }}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                  {expandido && (
                    <tr className="border-b border-border/60">
                      <td colSpan={colunas} className="px-4 py-3">
                        <TabelaCustoItem orcamento={o} contexto="item"
                          reconstruindo={reconstruindo === o.id} erro={erros[o.id]}
                          onReconstruir={() => reconstruir(o.id)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="text-center text-xs tabular-nums text-muted-foreground">
        Instalação {formatCurrency(instalacao)} · <span className="font-semibold text-foreground">Total {formatCurrency(pedido.total)}</span>
        {admin && <> · Custo {custo > 0 ? formatCurrency(custo) : '—'} · Margem {pct(margem)}</>}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {telefone && (
          <Button variant="outline" size="sm" onClick={copiar}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copiar telefone
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => navigate('/fechamento')}>
          Ver no Semanário
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
