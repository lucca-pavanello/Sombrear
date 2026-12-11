import { describe, it, expect } from 'vitest'
import { periodoInicialSemanario, mostrarSeria } from '../semanarioTela'

// data fixa: 10/12/2026, meio-dia
const AGORA = new Date(2026, 11, 10, 12, 0, 0)

describe('periodoInicialSemanario', () => {
  it('fica em "Este mês" quando o mês atual tem venda', () => {
    expect(periodoInicialSemanario(['2026-11-03T12:00:00', '2026-12-02T12:00:00'], AGORA))
      .toEqual({ periodo: 'mes' })
  })

  it('cai no mês da última venda quando o mês atual está vazio', () => {
    expect(periodoInicialSemanario(['2026-09-15T12:00:00', '2026-11-03T12:00:00', '2026-10-20T12:00:00'], AGORA))
      .toEqual({ periodo: 'custom', de: '2026-11-01', ate: '2026-11-30' })
  })

  it('vira o ano certo (última venda em dezembro do ano anterior)', () => {
    expect(periodoInicialSemanario(['2025-12-31T12:00:00'], new Date(2026, 0, 5)))
      .toEqual({ periodo: 'custom', de: '2025-12-01', ate: '2025-12-31' })
  })

  it('sem venda (ou só datas inválidas) fica em "Este mês"', () => {
    expect(periodoInicialSemanario([], AGORA)).toEqual({ periodo: 'mes' })
    expect(periodoInicialSemanario([null, undefined, 'lixo'], AGORA)).toEqual({ periodo: 'mes' })
  })
})

describe('mostrarSeria', () => {
  it('só aparece com 10 pontos ou mais de diferença', () => {
    expect(mostrarSeria(57, 59)).toBe(false)
    expect(mostrarSeria(50, 59.9)).toBe(false)
    expect(mostrarSeria(50, 60)).toBe(true)
    expect(mostrarSeria(70, 55)).toBe(true)
  })
})
