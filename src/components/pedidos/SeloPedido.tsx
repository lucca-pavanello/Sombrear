import { cn } from '@/lib/utils'
import { rotuloStatus, type Pedido } from '@/lib/pedidos'

/** Selo do status do pedido. Fechado = emerald; Sem resposta = neutro (o alerta fica no "há N dias"). */
export default function SeloPedido({ pedido, className }: { pedido: Pick<Pedido, 'status' | 'fechados' | 'itens'>; className?: string }) {
  const fechado = pedido.status === 'fechado'
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
      fechado
        ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : 'border-border bg-muted/60 text-muted-foreground',
      className,
    )}>
      {fechado && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
      {rotuloStatus(pedido)}
    </span>
  )
}
