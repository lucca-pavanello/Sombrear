import { describe, it, expect } from 'vitest'
import {
  ABAS_ESTOQUE, abasDaGaveta, botaoDaBarra, gruposDaBarra, nomeNaGaveta, subDoCaminho, ORDEM_SUBABAS,
} from '../estoque/abas'
import {
  avisoLeituraDomingo, avisoMateriaisParados, avisoSobrasSemBaixa, diaMes, ultimaSemana, type SobraParaAviso,
} from '../estoque/avisos'

// ids que já existiam antes da Rodada 1: todo link antigo tem de continuar abrindo
const IDS_ANTIGOS = ['visao-geral', 'entradas', 'vendas', 'produtos', 'fornecedores', 'localizacoes',
  'sobras', 'analises', 'acoes', 'configuracao', 'mercado-livre', 'lead-time', 'mover', 'sugestao', 'ponto-pedido']

describe('abas de Estoque', () => {
  it('/estoque abre em Sobras', () => {
    expect(subDoCaminho('estoque')).toBe('sobras')
    expect(subDoCaminho('/estoque/')).toBe('sobras')
    expect(subDoCaminho('estoque/vendas')).toBe('vendas')
  })

  it('a barra tem 5 abas em 2 grupos, na ordem combinada', () => {
    const g = gruposDaBarra()
    expect(g.map(x => x.grupo)).toEqual(['Dia a dia', 'Cadastro'])
    expect(g.flatMap(x => x.abas.map(a => a.label)))
      .toEqual(['Sobras', 'Mercado Livre', 'Materiais', 'Fornecedores', 'Entradas'])
  })

  it('a gaveta Mais tem as 6 telas sem uso, com os nomes novos', () => {
    expect(abasDaGaveta().map(a => a.label))
      .toEqual(['Resumo', 'Baixas avulsas', 'Onde fica', 'Análises', 'O que comprar', 'Ajustes de cálculo'])
  })

  it('nenhum endereço antigo se perde', () => {
    for (const id of IDS_ANTIGOS) expect(ORDEM_SUBABAS).toContain(id)
    expect(new Set(ABAS_ESTOQUE.map(a => a.id)).size).toBe(ABAS_ESTOQUE.length)
  })

  it('tela da gaveta acende o botão Mais e escreve o nome dela', () => {
    expect(botaoDaBarra('sobras')).toBe('sobras')
    expect(botaoDaBarra('vendas')).toBe('mais')
    expect(botaoDaBarra('sugestao')).toBe('mais')
    expect(nomeNaGaveta('vendas')).toBe('Baixas avulsas')
    expect(nomeNaGaveta('ponto-pedido')).toBe('O que comprar')
    expect(nomeNaGaveta('sobras')).toBeNull()
  })
})

const HOJE = new Date('2026-12-10T12:00:00')
const sobra = (p: Partial<SobraParaAviso> = {}): SobraParaAviso => ({
  status: 'disponivel', created_at: '2026-09-04T10:00:00', updated_at: '2026-09-04T10:00:00', vendida_em: null, ...p,
})

describe('avisoSobrasSemBaixa', () => {
  it('nunca houve baixa: conta desde a entrada das peças', () => {
    const a = avisoSobrasSemBaixa([sobra(), sobra(), sobra()], HOJE)
    expect(a?.disponiveis).toBe(3)
    expect(diaMes(a!.desde)).toBe('04/09')
  })

  it('usa a última baixa (vendida ou reservada) como referência', () => {
    const a = avisoSobrasSemBaixa([
      sobra(), sobra({ status: 'vendida', vendida_em: '2026-10-20T09:00:00' }),
      sobra({ status: 'reservada', updated_at: '2026-10-01T09:00:00' }),
    ], HOJE)
    expect(a?.disponiveis).toBe(1)
    expect(diaMes(a!.desde)).toBe('20/10')
  })

  it('baixa recente: sem aviso', () => {
    expect(avisoSobrasSemBaixa([sobra(), sobra({ status: 'vendida', vendida_em: '2026-12-01T09:00:00' })], HOJE)).toBeNull()
  })

  it('sem peça disponível: sem aviso', () => {
    expect(avisoSobrasSemBaixa([sobra({ status: 'vendida', vendida_em: '2026-01-01' })], HOJE)).toBeNull()
    expect(avisoSobrasSemBaixa([], HOJE)).toBeNull()
  })
})

describe('avisoMateriaisParados', () => {
  it('última alteração há mais de 30 dias: avisa com a data', () => {
    const a = avisoMateriaisParados([{ updated_at: '2026-04-19T10:00:00' }, { updated_at: '2026-04-27T15:00:00' }], HOJE)
    expect(diaMes(a!.ultima)).toBe('27/04')
  })
  it('algum material mexido há pouco: sem aviso', () => {
    expect(avisoMateriaisParados([{ updated_at: '2026-04-27' }, { updated_at: '2026-12-01T10:00:00' }], HOJE)).toBeNull()
  })
  it('lista vazia: sem aviso', () => {
    expect(avisoMateriaisParados([], HOJE)).toBeNull()
  })
})

describe('avisoLeituraDomingo', () => {
  it('anúncios parados em 29/11 com busca de 06/12: só anúncios atrasados', () => {
    const a = avisoLeituraDomingo({ 'o que procuraram': '2026-12-06', 'nossos anúncios': '2026-11-29' }, HOJE)
    expect(a?.atrasadas.map(x => x.parte)).toEqual(['nossos anúncios'])
    expect(diaMes(a!.atrasadas[0].ultima)).toBe('29/11')
  })
  it('as duas em dia: sem aviso (8 dias ainda é a semana)', () => {
    expect(avisoLeituraDomingo({ 'o que procuraram': '2026-12-06', 'nossos anúncios': '2026-12-06' }, HOJE)).toBeNull()
    expect(avisoLeituraDomingo({ 'o que procuraram': '2026-12-02', 'nossos anúncios': '2026-12-02' }, HOJE)).toBeNull()
  })
  it('parte que nunca gravou não conta como atraso', () => {
    expect(avisoLeituraDomingo({ 'o que procuraram': '2026-12-06', 'nossos anúncios': null }, HOJE)).toBeNull()
  })
  it('ultimaSemana pega a maior data', () => {
    expect(ultimaSemana([{ semana: '2026-11-29' }, { semana: '2026-12-06' }, { semana: '2026-11-22' }])).toBe('2026-12-06')
    expect(ultimaSemana([])).toBeNull()
  })
})
