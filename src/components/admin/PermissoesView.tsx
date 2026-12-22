import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAllProfiles } from '@/hooks/useProfile'
import { useQueryClient } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { tabela } from '@/components/shared/estilos'
interface Props {
  toast: (type: 'success' | 'error', message: string) => void
}

// Uma coluna por hub — Admin não tem coluna (admins têm acesso total automático)
const MODULOS = [
  { field: 'pode_orcamento', label: 'Orçamento' },
  { field: 'pode_estoque',   label: 'Estoque' },
  { field: 'pode_agente_ia', label: 'Agente IA' },
  { field: 'pode_conversas', label: 'Conversas' },
  { field: 'pode_precos',    label: 'Tabela de Preços' },
  { field: 'pode_fechamento', label: 'Semanário' },
] as const
type CampoPermissao = typeof MODULOS[number]['field']

export default function PermissoesView({ toast }: Props) {
  const { data: profiles = [], isLoading } = useAllProfiles()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState<string | null>(null)

  async function togglePermission(id: string, field: CampoPermissao, current: boolean | null | undefined) {
    setSaving(`${id}-${field}`)
    const { error } = await supabase
      .from('profiles')
      .update({ [field]: !current })
      .eq('id', id)
    setSaving(null)
    if (error) {
      toast('error', 'Erro ao salvar permissão')
    } else {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const approved = profiles.filter(p => p.approved === true)
  const pending  = profiles.filter(p => p.approved === null)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Permissões de Acesso</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Controle quais módulos cada usuário pode acessar. Admins têm acesso total automaticamente.
        </p>
      </div>

      <div className="overflow-x-auto superficie superficie-trilho">
        <table className="w-full min-w-[920px] table-fixed text-sm">
          <thead>
            <tr className={tabela.theadRowMatriz}>
              {/* só esta coluna tem largura: as de módulo dividem o resto por igual (table-fixed) */}
              <th className={cn(tabela.thMatriz, tabela.reguaMatriz, 'w-[260px]')}>Usuário</th>
              {MODULOS.map(m => (
                <th key={m.field} className={cn(tabela.thMatriz, tabela.reguaMatriz)}>{m.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {approved.map((p, i) => {
              const isAdminUser = p.is_admin
              return (
                <tr
                  key={p.id}
                  className={cn(
                    'border-b border-border last:border-0 transition-colors',
                    i % 2 === 0 ? 'bg-card' : 'bg-muted/20',
                    'hover:bg-muted/40',
                  )}
                >
                  <td className={cn('px-4 py-3', tabela.reguaMatriz)}>
                    <div className="flex flex-col gap-0.5 text-center">
                      <span className="font-medium text-foreground leading-tight">
                        {p.full_name || '—'}
                        {isAdminUser && (
                          <span className="ml-1.5 text-[10px] font-semibold text-primary bg-primary/10 rounded px-1 py-0.5">admin</span>
                        )}
                      </span>
                      <span className="truncate text-xs text-muted-foreground" title={p.email}>{p.email}</span>
                    </div>
                  </td>
                  {MODULOS.map(m => {
                    const key = `${p.id}-${m.field}`
                    return (
                      <td key={m.field} className={cn('px-4 py-3 text-center align-middle', tabela.reguaMatriz)}>
                        {isAdminUser ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={p[m.field] === true}
                            disabled={saving === key}
                            onChange={() => togglePermission(p.id, m.field, p[m.field])}
                            className={cn(
                              'h-4 w-4 rounded border-border align-middle accent-primary cursor-pointer',
                              saving === key && 'opacity-50 cursor-not-allowed',
                            )}
                          />
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            {approved.length === 0 && (
              <tr>
                <td colSpan={MODULOS.length + 1} className="px-4 py-8 text-center text-muted-foreground text-sm">
                  Nenhum usuário aprovado
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pending.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {pending.length} usuário{pending.length !== 1 ? 's' : ''} com aprovação pendente — gerencie em <strong>Usuários</strong>.
        </p>
      )}
    </div>
  )
}
