import { describe, expect, it } from 'vitest'
import { categoriaDe, nomeLegivel, parametrosIniciais, preencherModelo } from '@/lib/conversas/modelos'

describe('preencherModelo', () => {
  it('troca os campos preenchidos e deixa o resto como {{n}}', () => {
    expect(preencherModelo('Oi {{1}}, seu pedido {{2}} saiu.', ['Ana', ''])).toBe('Oi Ana, seu pedido {{2}} saiu.')
  })
  it('o mesmo campo pode aparecer duas vezes e espaços sobrando não contam', () => {
    expect(preencherModelo('{{1}} e {{1}}', ['  Rui '])).toBe('Rui e Rui')
  })
})

describe('parametrosIniciais', () => {
  it('{{1}} começa com o primeiro nome, o resto vazio', () => {
    expect(parametrosIniciais({ variaveis: 3 }, 'Maria da Silva')).toEqual(['Maria', '', ''])
    expect(parametrosIniciais({ variaveis: 0 }, 'Maria')).toEqual([])
    expect(parametrosIniciais({ variaveis: 1 }, null)).toEqual([''])
  })
})

describe('nomeLegivel e categoriaDe', () => {
  it('nome e categoria em português', () => {
    expect(nomeLegivel('retomar_orcamento')).toBe('Retomar orcamento')
    expect(categoriaDe('marketing')).toEqual({ rotulo: 'Marketing', cobrado: true })
    expect(categoriaDe('UTILITY').cobrado).toBe(false)
  })
})
