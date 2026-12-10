import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { Orcamento } from '@/lib/supabase'
import ListaPedidos from '@/components/pedidos/ListaPedidos'
import TabCalculoCusto from '@/components/tabs/TabCalculoCusto'
import { Button } from '@/components/ui/primitives'
import type { ToastType } from '@/hooks/useToast'

interface Props {
  data: Orcamento[]
  loading: boolean
  error?: boolean
  onRefetch?: () => void
  toast: (type: ToastType, message: string, opts?: { duration?: number; undoAction?: () => void }) => void
}

/**
 * Sub-aba "Orçamentos": a lista de pedidos. "Custos lançados" (só admin) é uma
 * vista à parte — `custos_internos` não tem ligação com pedido, então não se
 * mistura com a lista.
 */
export default function TabPlanilha({ data, loading, error, onRefetch, toast }: Props) {
  const [vista, setVista] = useState<'pedidos' | 'custos'>('pedidos')

  if (vista === 'custos') {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setVista('pedidos')}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar aos pedidos
        </Button>
        <TabCalculoCusto isLoading={loading} error={error} toast={toast} />
      </div>
    )
  }

  return (
    <ListaPedidos data={data} loading={loading} error={error} onRefetch={onRefetch} toast={toast}
      onCustos={() => setVista('custos')} />
  )
}
