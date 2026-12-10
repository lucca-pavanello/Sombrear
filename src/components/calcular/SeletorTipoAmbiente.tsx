import { cn } from '@/lib/utils'
import { segmentado } from '@/components/shared/estilos'
import type { TipoAmbiente } from '@/lib/orcamentoCompleto'

const TIPOS: { id: TipoAmbiente; rotulo: string }[] = [
  { id: 'persiana', rotulo: 'Persiana' },
  { id: 'cortina', rotulo: 'Cortina' },
]

/** Persiana ou cortina — a escolha é do ambiente; um ambiente não mistura os dois. */
export default function SeletorTipoAmbiente({ tipo, onChange, className }: {
  tipo: TipoAmbiente
  onChange: (novo: TipoAmbiente) => void
  className?: string
}) {
  return (
    <div role="group" aria-label="Tipo de produto do ambiente" className={cn(segmentado.trilho, 'w-fit shrink-0', className)}>
      {TIPOS.map(({ id, rotulo }) => (
        <button key={id} type="button" aria-pressed={tipo === id}
          onClick={() => { if (tipo !== id) onChange(id) }}
          className={cn(segmentado.item, 'py-1', tipo === id ? segmentado.ativo : segmentado.inativo)}>
          {rotulo}
        </button>
      ))}
    </div>
  )
}
