import type { ReactNode } from 'react'
import { AlertCircle, Copy, Layers, PenLine, Ruler, Tag, Trash2 } from 'lucide-react'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { BotaoAdicionar } from '@/components/ui/primitives'
import { campo, rotulo } from '@/components/shared/estilos'
import {
  MAIS_BARATO, MODEL_PH50, PH50_ACABAMENTOS, pretaIndisponivel,
  type Medida, type Persiana,
} from '@/lib/orcamentoCompleto'

const CORES_FERRAGEM = ['Sem', 'Branca', 'Preta']
const ACABAMENTOS = [
  'Sem', 'Bando Branco', 'Bando Preto', 'Kit Box',
  'Cadarço', 'Fita', 'Barra Niveladora',
]

export function Req() { return <span className="ml-0.5 text-destructive">*</span> }

/** Título discreto de um grupo de campos dentro do card do ambiente. */
export function GrupoCampos({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="pointer-events-none flex select-none items-center gap-2" aria-hidden="true">
        <span className="shrink-0 text-foreground/40">{icon}</span>
        <span className="text-[11px] font-bold uppercase tracking-wider text-foreground/50">{label}</span>
        <div className="h-px flex-1 bg-border/50" />
      </div>
      <div>{children}</div>
    </div>
  )
}

export type CampoPersiana = keyof Omit<Persiana, 'id' | 'medidas'>

/** Os campos de UMA persiana: produto, bandô à parte e medidas. */
export default function CamposPersiana({
  p, indice, total, modelos, tecidosDoModelo, catalogoCarregando, promo, opcoesEconomico,
  aoMudar, aoMudarModelo, aoMudarMedida, aoAdicionarMedida, aoRemoverMedida, aoRemover, aoCopiarAnterior,
}: {
  p: Persiana
  indice: number
  /** quantas persianas o ambiente tem — com uma só, o cabeçalho some */
  total: number
  modelos: string[]
  tecidosDoModelo: string[]
  catalogoCarregando: boolean
  promo?: { desconto_pct: number; promo_fim: string }
  opcoesEconomico: { value: string; label: string }[]
  aoMudar: (campo: CampoPersiana, valor: string | boolean) => void
  aoMudarModelo: (modelo: string) => void
  aoMudarMedida: (medidaId: number, campo: keyof Omit<Medida, 'id'>, valor: string) => void
  aoAdicionarMedida: () => void
  aoRemoverMedida: (medidaId: number) => void
  aoRemover: () => void
  aoCopiarAnterior?: () => void
}) {
  // Opção especial: o n8n detecta "MAIS BARATO" e resolve o tecido mais barato
  // do modelo ao vivo no banco (orçamento "a partir de")
  const tecidoOpcoes = tecidosDoModelo.length > 0 ? [MAIS_BARATO, ...tecidosDoModelo] : tecidosDoModelo
  const tecidoLivre = !catalogoCarregando && tecidoOpcoes.length === 0
  const isPH50 = p.modelo === MODEL_PH50
  const isEconomico = p.tecido === MAIS_BARATO
  const fmtData = (iso: string) => { const [y, m, d] = iso.split('-'); return y && m && d ? `${d}/${m}` : iso }
  const semSinal = (e: React.KeyboardEvent) => { if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault() }

  return (
    <div>
      {total > 1 && (
        <div className="mb-3 flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground/65">Persiana {indice + 1}</span>
          <div className="h-px flex-1 bg-border/50" />
          {aoCopiarAnterior && (
            <button type="button" onClick={aoCopiarAnterior}
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Copiar modelo/tecido da persiana anterior">
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copiar anterior
            </button>
          )}
          <button type="button" onClick={aoRemover} title="Remover persiana" aria-label={`Remover persiana ${indice + 1}`}
            className="shrink-0 rounded-lg p-1.5 text-foreground/40 transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive touch-manipulation">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <GrupoCampos icon={<Layers className="h-3 w-3" />} label="Produto">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={rotulo}>Modelo <Req /></label>
            <CustomSelect
              value={p.modelo}
              onChange={aoMudarModelo}
              options={modelos}
              placeholder={catalogoCarregando ? 'Carregando…' : modelos.length === 0 ? 'Nenhum modelo' : 'Selecione…'}
              disabled={catalogoCarregando}
            />
          </div>
          <div key={p.modelo}>
            <div className="flex items-center justify-between">
              <label className={rotulo}>Tecido <Req /></label>
              {tecidoLivre && p.modelo && (
                <span className="mb-1.5 flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  <PenLine className="h-2.5 w-2.5" aria-hidden="true" />Texto livre
                </span>
              )}
            </div>
            {tecidoOpcoes.length > 0 ? (
              <CustomSelect
                value={p.tecido}
                onChange={v => aoMudar('tecido', v)}
                options={tecidoOpcoes}
                placeholder="Selecione o tecido…"
                disabled={!p.modelo}
              />
            ) : (
              <input
                type="text" required disabled={!p.modelo}
                value={p.tecido}
                onChange={e => aoMudar('tecido', e.target.value)}
                className={campo}
                placeholder={!p.modelo ? 'Selecione um modelo primeiro' : 'Ex: Blackout, Solar Screen…'}
              />
            )}
            {promo && !isEconomico && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-primary">
                <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                Em promoção: −{promo.desconto_pct}% até {fmtData(promo.promo_fim)}. Avise o cliente.
              </p>
            )}
          </div>
          {isEconomico && (
            <div className="sm:col-span-2">
              <label className={rotulo}>Tipo de tecido (mais barato)</label>
              <CustomSelect
                value={p.economico_tipo}
                onChange={v => aoMudar('economico_tipo', v)}
                options={opcoesEconomico}
              />
              <p className="mt-1 text-[11px] text-foreground/65">
                Ex.: Blackout = o BK mais barato do modelo, não o tecido mais barato em geral.
              </p>
            </div>
          )}
          <div>
            <label className={rotulo}>Cor Ferragem</label>
            <CustomSelect value={p.cor_ferragem} onChange={v => aoMudar('cor_ferragem', v)} options={CORES_FERRAGEM} />
          </div>
          <div>
            <label className={rotulo}>
              Acabamento{isPH50 && <Req />}
              {isPH50 && (
                <span className="ml-1.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                  PH_50: obrigatório
                </span>
              )}
            </label>
            <CustomSelect
              value={p.acabamento}
              onChange={v => aoMudar('acabamento', v)}
              options={isPH50 ? PH50_ACABAMENTOS : ACABAMENTOS}
              placeholder={isPH50 ? 'Selecione Cadarço ou Fita…' : undefined}
            />
          </div>
        </div>

        {/* Vão largo dividido em peças costuma levar UM bandô cobrindo tudo.
            A loja pediu escolha marcável (14/08): desmarcado = um bandô
            por peça, como sempre; marcado abre medida e quantidade. */}
        {p.acabamento.startsWith('Bando') && (
          <div className="mt-3 rounded-lg border border-dashed p-3">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={p.bando_unico}
                onChange={e => {
                  const marcado = e.target.checked
                  aoMudar('bando_unico', marcado)
                  if (!marcado) {
                    aoMudar('bando_largura', '')
                    aoMudar('bando_qtd', '')
                  } else if (!p.bando_qtd) {
                    aoMudar('bando_qtd', '1')
                  }
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
              />
              <span>
                <span className="block text-sm font-medium">Bandô é uma peça só, diferente das persianas</span>
                <span className="block text-xs text-foreground/65">
                  ex.: porta de 5,20m dividida em 3 rolôs leva UM bandô de 5,20m.
                  Desmarcado, vai um bandô por peça.
                </span>
              </span>
            </label>
            {p.bando_unico && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className={rotulo}>Largura do bandô (m)</label>
                  <input className={campo} inputMode="decimal" value={p.bando_largura}
                    onChange={e => aoMudar('bando_largura', e.target.value)} placeholder="ex.: 5,20" />
                </div>
                <div>
                  <label className={rotulo}>Quantos bandôs</label>
                  <input className={campo} inputMode="numeric" value={p.bando_qtd}
                    onChange={e => aoMudar('bando_qtd', e.target.value)} placeholder="1" />
                </div>
              </div>
            )}
          </div>
        )}
      </GrupoCampos>

      <div className="mt-4">
        <GrupoCampos icon={<Ruler className="h-3 w-3" />} label="Medidas">
          <div className="space-y-2">
            {p.medidas.map((m, k) => (
              <div key={m.id}>
                <div className="flex items-end gap-2 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    {k === 0 && <label className={rotulo}>Largura (m) <Req /></label>}
                    <input type="text" inputMode="decimal" aria-label={k > 0 ? `Largura da medida ${k + 1}` : undefined}
                      value={m.largura} onChange={e => aoMudarMedida(m.id, 'largura', e.target.value.replace(',', '.'))}
                      onKeyDown={semSinal} className={campo} placeholder="2.50" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {k === 0 && <label className={rotulo}>Altura (m) <Req /></label>}
                    <input type="text" inputMode="decimal" aria-label={k > 0 ? `Altura da medida ${k + 1}` : undefined}
                      value={m.altura} onChange={e => aoMudarMedida(m.id, 'altura', e.target.value.replace(',', '.'))}
                      onKeyDown={semSinal} className={campo} placeholder="1.80" />
                  </div>
                  <div className="w-20 shrink-0">
                    {k === 0 && <label className={rotulo}>Qtd <Req /></label>}
                    <input type="number" min="1" required inputMode="numeric" aria-label={k > 0 ? `Quantidade da medida ${k + 1}` : undefined}
                      value={m.quantidade} onChange={e => aoMudarMedida(m.id, 'quantidade', e.target.value)}
                      onKeyDown={semSinal} className={campo} />
                  </div>
                  {p.medidas.length > 1 && (
                    <button type="button" onClick={() => aoRemoverMedida(m.id)} title="Remover medida" aria-label={`Remover medida ${k + 1}`}
                      className="mb-1 shrink-0 rounded-md p-2 text-foreground/40 transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive touch-manipulation">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {pretaIndisponivel(p.modelo, p.cor_ferragem, m.largura, m.altura) && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        Nessa medida a ferragem preta não existe
                      </p>
                      <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                        Acima de 2,51m de largura (ou 3,01m de altura) a rolô usa tubo de 50mm, que a loja só tem em <strong>branca</strong>.
                      </p>
                      <button type="button" onClick={() => aoMudar('cor_ferragem', 'Branca')}
                        className="mt-1.5 rounded-md bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-700 transition-colors hover:bg-amber-500/25 dark:text-amber-300">
                        Trocar para branca
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <BotaoAdicionar className="mt-2" onClick={aoAdicionarMedida}>Adicionar medida</BotaoAdicionar>
        </GrupoCampos>
      </div>
    </div>
  )
}
