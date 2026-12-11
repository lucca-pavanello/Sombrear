import { Copy, Layers, Ruler, Trash2 } from 'lucide-react'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { BotaoAdicionar } from '@/components/ui/primitives'
import { campo, rotulo } from '@/components/shared/estilos'
import type { CortinaConfig, MedidaCortina, ModeloCortina, SuporteCortina } from '@/lib/cortina'
import { GrupoCampos, Req } from './CamposPersiana'

const MODELOS: { value: ModeloCortina; label: string }[] = [
  { value: 'wave', label: 'Wave' },
  { value: 'pregas', label: 'Pregas' },
  { value: 'franzida', label: 'Franzida' },
]
const SUPORTES: { value: SuporteCortina; label: string }[] = [
  { value: 'trilho_simples', label: 'Trilho simples' },
  { value: 'trilho_duplo', label: 'Trilho duplo' },
  { value: 'varao_simples', label: 'Varão simples' },
  { value: 'varao_duplo', label: 'Varão duplo' },
]
const SEM_FORRO = 'Sem forro'
const caixa = 'h-4 w-4 shrink-0 accent-[hsl(var(--primary))]'
const opcao = 'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted/30'

export const novaMedidaCortina = (): MedidaCortina => ({ largura: '', altura: '', quantidade: '1' })

/** Os campos de UMA cortina — os mesmos da calculadora de cortina do Preço na hora. */
export default function CamposCortina({
  c, indice, total, tecidos, forros, carregando, aoMudar, aoRemover, aoDuplicar,
}: {
  c: CortinaConfig
  indice: number
  total: number
  tecidos: string[]
  forros: string[]
  carregando: boolean
  aoMudar: (patch: Partial<CortinaConfig>) => void
  aoRemover: () => void
  aoDuplicar: () => void
}) {
  const setMedida = (k: number, patch: Partial<MedidaCortina>) =>
    aoMudar({ medidas: c.medidas.map((m, i) => i === k ? { ...m, ...patch } : m) })

  return (
    <div>
      {total > 1 && (
        <div className="mb-3 flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground/65">Cortina {indice + 1}</span>
          <div className="h-px flex-1 bg-border/50" />
          <button type="button" onClick={aoDuplicar} title="Duplicar esta cortina"
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <Copy className="h-3 w-3" aria-hidden="true" />
            Duplicar
          </button>
          <button type="button" onClick={aoRemover} title="Remover cortina" aria-label={`Remover cortina ${indice + 1}`}
            className="shrink-0 rounded-lg p-1.5 text-foreground/40 transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive touch-manipulation">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <GrupoCampos icon={<Layers className="h-3 w-3" />} label="Produto">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={rotulo}>Modelo <Req /></label>
            <CustomSelect value={c.modelo} onChange={v => aoMudar({ modelo: v as ModeloCortina })} options={MODELOS} />
          </div>
          <div>
            <label className={rotulo}>Tecido <Req /></label>
            <CustomSelect value={c.tecido} onChange={v => aoMudar({ tecido: v })}
              options={tecidos} placeholder={carregando ? 'Carregando…' : 'Selecione o tecido…'} disabled={carregando} />
          </div>
          <div>
            <label className={rotulo}>Forro costurado junto</label>
            <CustomSelect value={c.forro ?? SEM_FORRO}
              onChange={v => aoMudar({ forro: v === SEM_FORRO ? null : v })}
              options={[SEM_FORRO, ...forros]} />
          </div>
          <div>
            <label className={rotulo}>Suporte</label>
            <CustomSelect value={c.suporte} onChange={v => aoMudar({ suporte: v as SuporteCortina })} options={SUPORTES} />
          </div>
          <label className={opcao}>
            <input type="checkbox" checked={c.franzido} className={caixa}
              onChange={e => aoMudar({ franzido: e.target.checked, franzidoTecido: e.target.checked ? c.franzidoTecido : null })} />
            Painel franzido atrás (forro separado)
          </label>
          <label className={opcao}>
            <input type="checkbox" checked={c.incluirColocacao} className={caixa}
              onChange={e => aoMudar({ incluirColocacao: e.target.checked })} />
            Com colocação
          </label>
          {c.franzido && (
            <div className="sm:col-span-2">
              <label className={rotulo}>Tecido do franzido</label>
              <CustomSelect value={c.franzidoTecido ?? ''} onChange={v => aoMudar({ franzidoTecido: v || null })}
                options={forros} placeholder="Selecione o forro do franzido…" />
            </div>
          )}
        </div>
      </GrupoCampos>

      <div className="mt-4">
        <GrupoCampos icon={<Ruler className="h-3 w-3" />} label="Medidas">
          <div className="space-y-2">
            {c.medidas.map((m, k) => (
              <div key={k} className="flex items-end gap-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  {k === 0 && <label className={rotulo}>Largura (m) <Req /></label>}
                  <input className={campo} inputMode="decimal" value={m.largura} placeholder="2,50"
                    aria-label={k > 0 ? `Largura da medida ${k + 1}` : undefined}
                    onChange={e => setMedida(k, { largura: e.target.value })} />
                </div>
                <div className="min-w-0 flex-1">
                  {k === 0 && <label className={rotulo}>Altura (m) <Req /></label>}
                  <input className={campo} inputMode="decimal" value={m.altura} placeholder="2,60"
                    aria-label={k > 0 ? `Altura da medida ${k + 1}` : undefined}
                    onChange={e => setMedida(k, { altura: e.target.value })} />
                </div>
                <div className="w-20 shrink-0">
                  {k === 0 && <label className={rotulo}>Qtd <Req /></label>}
                  <input className={campo} inputMode="numeric" value={m.quantidade}
                    aria-label={k > 0 ? `Quantidade da medida ${k + 1}` : undefined}
                    onChange={e => setMedida(k, { quantidade: e.target.value })} />
                </div>
                {c.medidas.length > 1 && (
                  <button type="button" title="Remover medida" aria-label={`Remover medida ${k + 1}`}
                    onClick={() => aoMudar({ medidas: c.medidas.filter((_, i) => i !== k) })}
                    className="mb-1 shrink-0 rounded-md p-2 text-foreground/40 transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive touch-manipulation">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <BotaoAdicionar className="mt-2" onClick={() => aoMudar({ medidas: [...c.medidas, novaMedidaCortina()] })}>
            Adicionar medida
          </BotaoAdicionar>
        </GrupoCampos>
      </div>
    </div>
  )
}
