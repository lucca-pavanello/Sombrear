/**
 * O dinheiro.
 *
 * Duas correções em relação ao painel antigo: a receita usa `valor_cobrado` quando
 * existe (era o que fazia esta aba e a "Por canal" mostrarem faturamentos diferentes
 * para o mesmo mês), e o ticket médio é por PEDIDO, não por item — três persianas num
 * pedido só são três linhas em `orcamentos`, e dividir por linha dava um ticket que não
 * existe em nota fiscal nenhuma.
 */
import { Wallet } from 'lucide-react'
import { tabela } from '@/components/shared/estilos'
import { InfoTooltip } from '@/components/ui/InfoTooltip'
import type { LinhaModelo } from '@/lib/analises'
import { formatCurrency, cn } from '@/lib/utils'
import { SecaoAnalise } from './base'

export default function BlocoDinheiro({
  porModelo,
}: {
  porModelo: LinhaModelo[]
}) {
  const comVenda = porModelo.filter((l) => l.vendas > 0)
  const totais = comVenda.reduce(
    (s, l) => ({ vendas: s.vendas + l.vendas, receita: s.receita + l.receita, custo: s.custo + l.custo }),
    { vendas: 0, receita: 0, custo: 0 },
  )

  return (
    <SecaoAnalise
      icone={Wallet}
      titulo="Rentabilidade por modelo"
    >
      {comVenda.length === 0 ? (
        <p className="py-6 text-center text-sm text-foreground/50">Nenhuma venda fechada neste período.</p>
      ) : (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-foreground/50">
            <InfoTooltip label="Só vendas fechadas"
              tip="Receita, custo e margem saem só das vendas fechadas do período. Cotação é uso da calculadora pelo balcão e fica em coluna própria — misturar o custo das cotações com a receita das vendas já produziu margem de -1851% nesta tela." />
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-center">
              <thead>
                <tr className={tabela.theadRow}>
                  <th className={cn(tabela.th, 'text-center')}>Modelo</th>
                  <th className={tabela.th}>Cotações</th>
                  <th className={tabela.th}>Vendas</th>
                  <th className={tabela.th}>Receita</th>
                  <th className={tabela.th}>Custo</th>
                  <th className={tabela.th}>Margem</th>
                </tr>
              </thead>
              <tbody>
                {comVenda.map((l) => (
                  <tr key={l.modelo} className={tabela.tr}>
                    <td className={cn(tabela.td, 'text-center font-medium')}>{l.modelo}</td>
                    <td className={cn(tabela.td, 'tabular-nums text-muted-foreground')}>{l.cotacoes}</td>
                    <td className={cn(tabela.td, 'tabular-nums')}>{l.vendas}</td>
                    <td className={cn(tabela.td, 'tabular-nums font-semibold')}>{formatCurrency(l.receita)}</td>
                    <td className={cn(tabela.td, 'tabular-nums text-muted-foreground')}>
                      {l.custo > 0 ? formatCurrency(l.custo) : '—'}
                    </td>
                    <td className={cn(tabela.td, 'tabular-nums')}>
                      {l.margem !== null ? `${l.margem.toFixed(0)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className={tabela.tfootRow}>
                  <td className={cn(tabela.tfootCell, 'text-center')}>Total</td>
                  <td className={tabela.tfootCell} />
                  <td className={cn(tabela.tfootCell, 'tabular-nums')}>{totais.vendas}</td>
                  <td className={cn(tabela.tfootCell, 'tabular-nums')}>{formatCurrency(totais.receita)}</td>
                  <td className={cn(tabela.tfootCell, 'tabular-nums')}>
                    {totais.custo > 0 ? formatCurrency(totais.custo) : '—'}
                  </td>
                  <td className={cn(tabela.tfootCell, 'tabular-nums')}>
                    {totais.receita > 0 && totais.custo > 0
                      ? `${(((totais.receita - totais.custo) / totais.receita) * 100).toFixed(0)}%`
                      : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </SecaoAnalise>
  )
}
