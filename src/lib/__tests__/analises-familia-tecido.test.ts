import { describe, it, expect } from 'vitest'
import { familiaTecido } from '@/lib/analises/dinheiro'

describe('familiaTecido', () => {
  it.each([
    ['SCREEN 1% CINZA', 'Screen 1%'],
    ['SCREEN 3% BEGE', 'Screen 3%'],
    ['BK NAPOLES CREME NOVO', 'Blackout'],
    ['BK MIAMI CINZA', 'Blackout'],
    ['TRANSLÚCIDO LINHO', 'Translúcido'],
    ['DOUBLE PRETO', 'Double'],
    ['', 'Sem tecido'],
    [null, 'Sem tecido'],
  ])('%s → %s', (entrada, esperado) => {
    expect(familiaTecido(entrada)).toBe(esperado)
  })
})
