import { describe, expect, it } from 'vitest'
import { atendenteDe, ehIA, escolhiveis, meuAgente, passaAtendente, rotuloDoAgente, type Agente, type Atendimento } from '@/lib/conversas/atendentes'

const AMANDA: Agente = { id: 5, nome: 'Atendente Amanda', email: null, membro: true }
const STELLA: Agente = { id: 3, nome: 'Stella', email: 'stella@loja.com', membro: true }
const THAIS: Agente = { id: 23, nome: 'Thaís Souza', email: 'thais@loja.com', membro: true }
const LUCCA: Agente = { id: 1, nome: 'Lucca', email: null, membro: false }
const AT: Atendimento = { agentes: [AMANDA, STELLA, THAIS, LUCCA], atribuidas: { 10: 23, 11: 5 } }

describe('atendentes', () => {
  it('rótulo: a Amanda é a IA; os outros, o primeiro nome', () => {
    expect(ehIA(AMANDA)).toBe(true)
    expect(rotuloDoAgente(AMANDA)).toBe('Amanda (IA)')
    expect(rotuloDoAgente(THAIS)).toBe('Thaís')
    expect(rotuloDoAgente({ nome: 'Atendente Stella' })).toBe('Stella')
  })

  it('quem atende cada conversa', () => {
    expect(atendenteDe(10, AT)).toBe(23)
    expect(atendenteDe(99, AT)).toBeNull()
    expect(atendenteDe(10, { ...AT, atribuidas: null })).toBeNull()
  })

  it('meu agente: pelo e-mail, senão pelo primeiro nome único', () => {
    expect(meuAgente(AT.agentes, { email: 'THAIS@loja.com' })?.id).toBe(23)
    expect(meuAgente(AT.agentes, { email: 'x@y.z', nome: 'Thais Lima' })?.id).toBe(23)
    expect(meuAgente(AT.agentes, { nome: 'Amanda' })).toBeNull()
    expect(meuAgente([...AT.agentes, { ...STELLA, id: 9, email: null }], { nome: 'Stella' })).toBeNull()
  })

  it('filtro: minhas, ninguém, por agente; sem a lista, só "todas"', () => {
    expect(passaAtendente(10, 'minhas', AT, 23)).toBe(true)
    expect(passaAtendente(11, 'minhas', AT, 23)).toBe(false)
    expect(passaAtendente(12, 'ninguem', AT, 23)).toBe(true)
    expect(passaAtendente(11, 5, AT, null)).toBe(true)
    expect(passaAtendente(10, null, undefined, null)).toBe(true)
    expect(passaAtendente(12, 'ninguem', { ...AT, atribuidas: null }, null)).toBe(false)
  })

  it('escolhíveis: só os da caixa, a Amanda primeiro', () => {
    expect(escolhiveis(AT.agentes).map(a => a.id)).toEqual([5, 3, 23])
  })
})
