import { describe, expect, it } from 'vitest'
import { fraseErroMeta } from '@/lib/conversas/errosMeta'

describe('erro de entrega em português', () => {
  it('Meta: código conhecido vira frase com a origem', () => {
    const f = fraseErroMeta('131042: Business eligibility payment issue')
    expect(f).toContain('Pagamento pendente na Meta')
    expect(f).toContain('(código 131042)')
  })
  it('Uazapi: não fala em Meta e devolve o texto como veio quando não conhece', () => {
    expect(fraseErroMeta('algo estranho', { oficial: false })).toBe('algo estranho')
  })
})
