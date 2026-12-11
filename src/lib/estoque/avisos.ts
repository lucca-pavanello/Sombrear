/**
 * Contas dos avisos de Estoque. Só leitura do que a tela já carrega; nada aqui grava.
 *
 * Cada aviso devolve `null` quando não há o que pedir, para a tela não mostrar faixa à toa.
 */

const DIA = 86_400_000

function dataDe(iso: string | null | undefined): Date | null {
  if (!iso) return null
  // 'YYYY-MM-DD' sozinho vira meia-noite local, não UTC (senão 06/12 viraria 05/12 no Brasil)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

function diasEntre(antes: Date, depois: Date): number {
  return Math.floor((depois.getTime() - antes.getTime()) / DIA)
}

/** 04/09 */
export function diaMes(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ─── Sobras ──────────────────────────────────────────────────────────────────

export interface SobraParaAviso {
  status: 'disponivel' | 'reservada' | 'vendida'
  created_at: string
  updated_at: string
  vendida_em: string | null
}

export const DIAS_SOBRAS_SEM_BAIXA = 30

/**
 * "153 peças disponíveis e nenhuma baixa desde 04/09."
 *
 * Baixa = peça marcada como vendida ou reservada. A data de referência é a última baixa;
 * se nunca houve, é o dia em que a primeira peça entrou na lista. Aparece quando essa data
 * tem `dias` ou mais e ainda há peça disponível.
 */
export function avisoSobrasSemBaixa(
  sobras: SobraParaAviso[], hoje: Date, dias = DIAS_SOBRAS_SEM_BAIXA,
): { disponiveis: number; desde: Date } | null {
  const disponiveis = sobras.filter(s => s.status === 'disponivel').length
  if (disponiveis === 0) return null
  const baixas = sobras
    .filter(s => s.status !== 'disponivel')
    .map(s => dataDe(s.vendida_em ?? s.updated_at))
    .filter((d): d is Date => d !== null)
  let desde: Date | null
  if (baixas.length) {
    desde = new Date(Math.max(...baixas.map(d => d.getTime())))
  } else {
    const entradas = sobras.map(s => dataDe(s.created_at)).filter((d): d is Date => d !== null)
    desde = entradas.length ? new Date(Math.min(...entradas.map(d => d.getTime()))) : null
  }
  if (!desde || diasEntre(desde, hoje) < dias) return null
  return { disponiveis, desde }
}

// ─── Materiais ───────────────────────────────────────────────────────────────

export const DIAS_MATERIAIS_PARADOS = 30

/**
 * "Saldos da contagem de 27/04." Usa a última alteração de qualquer material: entrada,
 * saída ou ajuste mexem no saldo e atualizam a data. Aparece quando a mais recente tem
 * `dias` ou mais.
 */
export function avisoMateriaisParados(
  produtos: { updated_at: string | null | undefined }[], hoje: Date, dias = DIAS_MATERIAIS_PARADOS,
): { ultima: Date } | null {
  const datas = produtos.map(p => dataDe(p.updated_at)).filter((d): d is Date => d !== null)
  if (!datas.length) return null
  const ultima = new Date(Math.max(...datas.map(d => d.getTime())))
  return diasEntre(ultima, hoje) >= dias ? { ultima } : null
}

// ─── Mercado Livre ───────────────────────────────────────────────────────────

/** O robô roda todo domingo; mais de 8 dias sem semana nova = a deste domingo não veio. */
export const DIAS_LEITURA_ATRASADA = 8

export type ParteLeitura = 'o que procuraram' | 'nossos anúncios'

/**
 * "A leitura de domingo não chegou esta semana." Olha as duas partes separado, porque o
 * robô pode gravar uma e falhar na outra (em 06/12 veio a busca e não vieram os anúncios).
 * Parte que nunca gravou nada não conta como atraso: lá a tela já diz que ainda não há semana.
 */
export function avisoLeituraDomingo(
  ultimas: Record<ParteLeitura, string | null>, hoje: Date, dias = DIAS_LEITURA_ATRASADA,
): { atrasadas: { parte: ParteLeitura; ultima: Date }[] } | null {
  const atrasadas = (Object.entries(ultimas) as [ParteLeitura, string | null][])
    .map(([parte, iso]) => ({ parte, ultima: dataDe(iso) }))
    .filter((x): x is { parte: ParteLeitura; ultima: Date } => x.ultima !== null && diasEntre(x.ultima, hoje) > dias)
  return atrasadas.length ? { atrasadas } : null
}

/** Semana mais recente de uma lista `{ semana: 'YYYY-MM-DD' }`, ou null. */
export function ultimaSemana(linhas: { semana: string }[]): string | null {
  let max: string | null = null
  for (const l of linhas) if (l.semana && (max === null || l.semana > max)) max = l.semana
  return max
}
