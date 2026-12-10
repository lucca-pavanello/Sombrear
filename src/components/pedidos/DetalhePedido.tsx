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

  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground'
  const colunas = admin ? 7 : 5

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <colgroup>
            <col className="w-[18%]" />
            <col />
            <col className="w-16" />
            <col className="w-32" />
            {admin && <col className="w-32" />}
            {admin && <col className="w-20" />}
            <col className="w-20" />
          </colgroup>
          <thead>
            <tr className="border-b border-border/60 bg-muted/20">
              <th className={cn(th, 'text-left')}>Ambiente</th>
              <th className={cn(th, 'text-left')}>Item</th>
              <th className={cn(th, 'text-right')}>Peças</th>
              <th className={cn(th, 'text-right')}>Valor</th>
              {admin && <th className={cn(th, 'text-right')}>Custo</th>}
              {admin && <th className={cn(th, 'text-right')}>Margem</th>}
              <th className={th}><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {pedido.itens.map((o) => {
              const expandido = admin && aberto === o.id
              return (
                <Fragment key={o.id}>
                  <tr
                    className={cn(admin && 'cursor-pointer transition-colors hover:bg-muted/20')}
                    onClick={admin ? () => setAberto(a => (a === o.id ? null : o.id)) : undefined}
                    aria-expanded={admin ? expandido : undefined}
                  >
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{o.ambiente || '—'}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-foreground">{[o.modelo, o.tecido].filter(Boolean).join(' · ') || descricaoItem(o)}</p>
                      {medida(o) && <p className="text-xs tabular-nums text-muted-foreground">{medida(o)}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{o.quantidade}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(Number(o.valor_venda ?? 0))}</td>
                    {admin && <td className="px-3 py-2.5 text-right tabular-nums text-foreground/75">{o.custo_tecido ? formatCurrency(Number(o.custo_tecido)) : '—'}</td>}
                    {admin && <td className="px-3 py-2.5 text-right tabular-nums text-foreground/75">{pct(margemDe(o))}</td>}
                    <td className="px-2 py-2.5">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button variant="ghost" size="sm" aria-label={`Editar ${descricaoItem(o)}`} title="Editar item"
                          onClick={(e) => { e.stopPropagation(); onEditar(o) }}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {admin && (
                          <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', expandido && 'rotate-180')}
                            aria-label={expandido ? 'Fechar custo item a item' : 'Ver custo item a item'} />
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandido && (
                    <tr>
                      <td colSpan={colunas} className="bg-muted/20 px-4 py-3">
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

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border bg-muted/20 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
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
        <p className="flex flex-wrap items-baseline justify-end gap-x-4 gap-y-1 px-2 text-xs tabular-nums text-muted-foreground">
          {instalacao > 0 && <span>Instalação <span className="text-foreground">{formatCurrency(instalacao)}</span></span>}
          {admin && <span>Custo <span className="text-foreground">{custo > 0 ? formatCurrency(custo) : '—'}</span></span>}
          {admin && <span>Margem <span className="text-foreground">{pct(margem)}</span></span>}
          <span className="text-sm">Total <span className="text-base font-bold text-foreground">{formatCurrency(pedido.total)}</span></span>
        </p>
      </div>
    </div>
  )
}
