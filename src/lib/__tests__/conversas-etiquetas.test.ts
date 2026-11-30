import { describe, expect, it } from 'vitest'
import {
  etiquetaDe, etiquetasDaLista, etiquetasVisiveis, limparRotulo, nomeDaEtiqueta, passaEtiqueta, recusaDaNova, trocarEtiqueta,
  type Etiqueta,
} from '@/lib/conversas/etiquetas'

const catalogo = new Map<string, Etiqueta>([
  ['falta-pagar', { nome: 'falta-pagar', rotulo: 'Falta pagar', cor: 'rosa' }],
  ['ligacao', { nome: 'ligacao', rotulo: 'Ligação', cor: 'azul' }],
])

describe('nome e rótulo', () => {
  it('o nome que o Chatwoot aceita sai do rótulo', () => {
    expect(nomeDaEtiqueta('Falta pagar!')).toBe('falta-pagar')
    expect(nomeDaEtiqueta('  Orçamento   enviado ')).toBe('orcamento-enviado')
    expect(nomeDaEtiqueta('Pedido nº 2')).toBe('pedido-n-2')
    expect(nomeDaEtiqueta('!!!')).toBeNull()
    expect(nomeDaEtiqueta('a'.repeat(50))!.length).toBe(40)
  })

  it('rótulo limpo e etiqueta fora do catálogo', () => {
    expect(limparRotulo('  Cliente   VIP ')).toBe('Cliente VIP')
    expect(limparRotulo('   ')).toBeNull()
    expect(etiquetaDe('ligacao', catalogo).rotulo).toBe('Ligação')
    expect(etiquetaDe('resolvendo-st', catalogo)).toEqual({ nome: 'resolvendo-st', rotulo: 'Resolvendo st', cor: 'cinza' })
  })
})

describe('filtro', () => {
  it('a humano não aparece e nada repete', () => {
    expect(etiquetasVisiveis({ etiquetas: ['humano', 'ligacao', 'Ligacao', ' '] })).toEqual(['ligacao'])
    expect(etiquetasVisiveis({ etiquetas: null })).toEqual([])
  })

  it('passa quem tem pelo menos uma das escolhidas', () => {
    const c = { etiquetas: ['ligacao', 'humano'] }
    expect(passaEtiqueta(c, [])).toBe(true)
    expect(passaEtiqueta(c, ['falta-pagar', 'ligacao'])).toBe(true)
    expect(passaEtiqueta(c, ['falta-pagar'])).toBe(false)
    expect(passaEtiqueta(c, ['humano'])).toBe(false)
  })

  it('a mais usada primeiro; a do catálogo sem conversa entra com 0', () => {
    const l = etiquetasDaLista([{ etiquetas: ['ligacao'] }, { etiquetas: ['ligacao', 'quer-fechar'] }, { etiquetas: ['humano'] }], catalogo)
    expect(l.map(e => [e.nome, e.n])).toEqual([['ligacao', 2], ['quer-fechar', 1], ['falta-pagar', 0]])
  })
})

describe('editar', () => {
  it('trocar mexe só na etiqueta pedida', () => {
    expect(trocarEtiqueta(['humano', 'ligacao'], 'falta-pagar', true)).toEqual(['humano', 'ligacao', 'falta-pagar'])
    expect(trocarEtiqueta(['humano', 'ligacao'], 'ligacao', false)).toEqual(['humano'])
  })

  it('recusa nome vazio, a humano, as da Amanda e repetida', () => {
    expect(recusaDaNova('', catalogo)).toMatch(/Escreva/)
    expect(recusaDaNova('Humano', catalogo)).toMatch(/pausa a IA/)
    expect(recusaDaNova('Quer fechar', catalogo)).toMatch(/Amanda/)
    expect(recusaDaNova('falta PAGAR', catalogo)).toMatch(/Já existe: Falta pagar/)
    expect(recusaDaNova('Cliente VIP', catalogo)).toBeNull()
  })
})
