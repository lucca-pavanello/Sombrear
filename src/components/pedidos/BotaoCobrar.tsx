import { MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { linkWhatsApp } from '@/lib/acompanhar'
import type { Pedido } from '@/lib/pedidos'

/**
 * Cobrar pelo WhatsApp: abre a conversa com a mensagem pronta. É um link (`<a>`),
 * não um botão, porque leva para fora do dash. Moldura do `Button variant="outline"`,
 * ícone e texto verdes; hover neutro (laranja de fundo é proibido nesta tela).
 */
export default function BotaoCobrar({ pedido, className }: { pedido: Pick<Pedido, 'cliente' | 'telefone' | 'itens'>; className?: string }) {
  const href = linkWhatsApp(pedido)
  if (!href) return null
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={`Cobrar ${pedido.cliente || 'o cliente'} no WhatsApp`}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold',
        'text-emerald-700 transition-all duration-150 hover:border-emerald-500/40 hover:bg-muted/40 dark:text-emerald-400',
        'active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        className,
      )}
    >
      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
      WhatsApp
    </a>
  )
}
