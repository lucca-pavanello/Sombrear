/**
 * Uma linha por pedido — a versão de tabela (desktop) e a de lista (celular,
 * no molde da `ListaConversas`). As duas abrem o detalhe no lugar.
 */
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn, formatCurrency } from '@/lib/utils'
import { faixaEspera } from '@/lib/desfecho'
import { formatarTelefone } from '@/lib/acompanhar'
import type { Pedido } from '@/lib/pedidos'
import { tabela } from '@/components/shared/estilos'
import SeloPedido from './SeloPedido'
import BotaoCobrar from './BotaoCobrar'

export const COLUNAS_PEDIDO = 6

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

function HaDias({ dias, className }: { dias: number; className?: string }) {
  const texto = dias === 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`
  return <span className={cn('text-xs font-medium tabular-nums', faixaEspera(dias).cor, className)}>{texto}</span>
}

/** Cobrar: WhatsApp quando dá; sem telefone, um atalho para preencher; fechado, nada. */
function Cobrar({ pedido, onSemTelefone }: { pedido: Pedido; onSemTelefone: () => void }) {
  if (pedido.status !== 'sem-resposta') return <span className="text-muted-foreground" aria-label="Nada a cobrar">—</span>
  if (pedido.telefone) return <BotaoCobrar pedido={pedido} />
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onSemTelefone() }}
      title="Abrir o orçamento para preencher o telefone"
      className="rounded text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
      sem telefone
    </button>
  )
}

type Props = {
  pedido: Pedido
  aberto: boolean
  onAlternar: () => void
  onSemTelefone: () => void
  /** o detalhe, montado só quando aberto */
  children?: ReactNode
}

export function LinhaPedido({ pedido: p, aberto, onAlternar, onSemTelefone, children }: Props) {
  const nome = p.cliente || 'Sem nome'
  return (
    <>
      <tr className={cn(tabela.tr, 'cursor-pointer', aberto && 'border-b-0')} onClick={onAlternar}>
        <td className={cn(tabela.td, 'text-center')}>
          <button type="button" aria-expanded={aberto} aria-label={`${aberto ? 'Fechar' : 'Abrir'} o pedido de ${nome}`}
            onClick={(e) => { e.stopPropagation(); onAlternar() }}
            className="inline-flex items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', aberto && 'rotate-180 text-primary')} aria-hidden="true" />
            <span className="flex flex-col">
              <span className={cn('text-sm font-semibold', aberto && 'text-primary')}>{nome}</span>
              {p.telefone && <span className="text-xs tabular-nums text-muted-foreground">{formatarTelefone(p.telefone)}</span>}
            </span>
          </button>
        </td>
        <td className={cn(tabela.td, 'text-center tabular-nums')}>{p.itens.length}</td>
        <td className={cn(tabela.td, 'text-center font-semibold tabular-nums')}>{formatCurrency(p.total)}</td>
        <td className={cn(tabela.td, 'text-center')}>
          <span className="flex flex-col items-center">
            <span className="text-xs tabular-nums text-foreground/75">{dataCurta(p.data)}</span>
            {p.status === 'sem-resposta' && <HaDias dias={p.dias} />}
          </span>
        </td>
        <td className={cn(tabela.td, 'text-center')}><SeloPedido pedido={p} /></td>
        <td className={cn(tabela.td, 'text-center')}><Cobrar pedido={p} onSemTelefone={onSemTelefone} /></td>
      </tr>
      {aberto && (
        <tr className="border-b border-border/60 last:border-0">
          <td colSpan={COLUNAS_PEDIDO} className="px-4 pb-4 pt-1">{children}</td>
        </tr>
      )}
    </>
  )
}

export function LinhaPedidoMobile({ pedido: p, aberto, onAlternar, onSemTelefone, children }: Props) {
  const nome = p.cliente || 'Sem nome'
  const itens = `${p.itens.length} ${p.itens.length === 1 ? 'item' : 'itens'}`
  return (
    <li className="border-b border-border/60 last:border-0">
      <div role="button" tabIndex={0} aria-expanded={aberto} onClick={onAlternar}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAlternar() } }}
        className="flex w-full flex-col gap-1.5 px-3 py-3 text-left transition-colors hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60">
        <div className="flex items-baseline justify-between gap-3">
          <span className={cn('min-w-0 truncate text-sm font-semibold', aberto && 'text-primary')}>{nome}</span>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(p.total)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">{itens}</span>
          <span aria-hidden="true">·</span>
          {p.status === 'sem-resposta' ? <HaDias dias={p.dias} /> : <span className="tabular-nums">{dataCurta(p.data)}</span>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <SeloPedido pedido={p} />
          {p.status === 'sem-resposta' && <Cobrar pedido={p} onSemTelefone={onSemTelefone} />}
        </div>
      </div>
      {aberto && <div className="px-1 pb-3">{children}</div>}
    </li>
  )
}
