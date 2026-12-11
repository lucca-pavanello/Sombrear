/**
 * Regras de tela do Semanário (aba Fechamento) — lógica pura, sem React.
 */

/**
 * Período com que o Semanário abre. "Este mês" vazio assusta (parece que as
 * vendas sumiram): se o mês atual não tem venda, abre no mês da última venda.
 * Sem venda nenhuma, fica em "Este mês" mesmo.
 */
export function periodoInicialSemanario(
  datas: (string | null | undefined)[],
  agora: Date = new Date(),
): { periodo: 'mes' } | { periodo: 'custom'; de: string; ate: string } {
  let ultima: Date | null = null
  for (const raw of datas) {
    if (!raw) continue
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) continue
    if (d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth()) {
      return { periodo: 'mes' }
    }
    if (!ultima || d > ultima) ultima = d
  }
  if (!ultima) return { periodo: 'mes' }
  const iso = (dia: Date) =>
    `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`
  return {
    periodo: 'custom',
    de: iso(new Date(ultima.getFullYear(), ultima.getMonth(), 1)),
    ate: iso(new Date(ultima.getFullYear(), ultima.getMonth() + 1, 0)),
  }
}

/** A partir de quantos pontos de diferença o "seria X%" aparece. */
export const LIMIAR_SERIA_PCT = 10

/** Mostra "seria X%" só quando o ajuste mexeu de verdade na margem (≥ 10 pontos). */
export const mostrarSeria = (pctReal: number, pctCalc: number) =>
  Math.abs(pctReal - pctCalc) >= LIMIAR_SERIA_PCT
