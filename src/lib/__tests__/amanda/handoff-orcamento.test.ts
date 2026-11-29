/**
 * O handoff com as frases fixas e a ferramenta de orçamento, rodando o código vivo dos nós (vivo/codigo.ts) pelas
 * portas da Amanda em código. As calculadoras correm sobre as fixtures de preço de 13/08 (as do motor.test.ts).
 */
import { describe, expect, it } from 'vitest'
import { decidirHandoff, chaveEstado } from '../../../../supabase/functions/_amanda/handoff'
import { camposDaMensagem } from '../../../../supabase/functions/_amanda/turno'
import { calcularOrcamento, rodarCalculadora, CALCULADORAS, tabelasDaRodada } from '../../../../supabase/functions/_amanda/orcamento'
import { corpo, portasFalsas } from './apoio'
import persiana from '../fixtures/precos-persiana.json'
import cortina from '../fixtures/precos-cortina.json'
import { simular, type DadosSim, type EntradaSim } from '../../simulador'

const agora = new Date('2026-11-28T15:00:00Z')
async function ho(msg: string, o: { labels?: string[]; lead?: any; modo?: 'ativo' | 'sombra'; p?: ReturnType<typeof portasFalsas>; nome?: string } = {}) {
  const body = corpo({ content: msg, conversation: { labels: o.labels ?? [] }, ...(o.nome !== undefined ? { sender: { id: 77, name: o.nome, phone_number: '+5511900000000' } } : {}) })
  const p = o.p ?? portasFalsas({ modo: o.modo ?? 'ativo' })
  const r = await decidirHandoff({ si4: camposDaMensagem(body, msg), body, msgLead: msg, lead: o.lead ?? null, modo: o.modo ?? 'ativo', p, agora })
  return { ...r, p }
}

describe('handoff (code_handoff | pedido_ou_pessoa vivo)', () => {
  it('pedido em andamento: pede nome e número do pedido, com a frase fixa', async () => {
    const { h } = await ho('cadê minha persiana? já faz 20 dias')
    expect(h.handoff).toBe(true)
    expect(h.etapa).toBe('pedir_dados')
    expect(h.resposta).toBe('Olá, tudo bem com vc? Por gentileza, deixe o seu nome e o número do pedido (se tiver com vc), que o setor responsável entrará em contato.')
    expect(h.labels_novas).toContain('aguardando-pedido')
    expect(h.avisar_grupo).toBe(false)
  })
  it('responde os dados do pedido: avisa o grupo e passa pra equipe', async () => {
    const { h } = await ho('Maria, pedido 1234', { labels: ['aguardando-pedido'] })
    expect(h.etapa).toBe('dados_recebidos')
    expect(h.avisar_grupo).toBe(true)
    expect(h.labels_novas).toContain('humano')
    expect(h.alerta).toContain('Aguarda retorno do pedido')
  })
  it('cita a Stella com o nome do contato: avisa a Stella na hora', async () => {
    const { h } = await ho('quero falar com a Stella')
    expect(h.etapa).toBe('passar_stella')
    expect(h.resposta).toBe('Aqui é a Amanda, do primeiro atendimento da Sombrear. Vou informar a Stella para dar continuidade ao seu atendimento.')
    expect(h.avisar_grupo).toBe(true)
  })
  it('cita a Stella sem nome conhecido (contato só com número): pede o nome', async () => {
    const { h } = await ho('quero falar com a Stella', { nome: '~+55 11 90000-0000' })
    expect(h.etapa).toBe('pedir_nome')
    expect(h.resposta).toBe('Aqui é a Amanda, do primeiro atendimento da Sombrear. Vou informar a Stella para dar continuidade ao seu atendimento — só me confirma o seu nome, por favor?')
  })
  it('"obrigada, Stella!" é cortesia: segue com a IA', async () => {
    const { h } = await ho('obrigada, Stella!')
    expect(h.handoff).toBe(false)
  })
  it('persiana comum: sem handoff, a Secretaria responde', async () => {
    const { h } = await ho('quanto fica um rolô blackout 1,40 x 1,60?')
    expect(h.handoff).toBe(false)
    expect(h.etapa).toBe('')
  })
  it('caso Marcia (v10): adiar a cortina e pedir o rolô não vira handoff', async () => {
    const { h } = await ho('quero fazer a cotação no rolô. Deixando a cortina por enquanto')
    expect(h.handoff).toBe(false)
  })
  it('pedido misto (cortina romana + persiana): o aviso vai pelo canal de avisos no ativo, nunca pela Uazapi da loja', async () => {
    const { h, avisosEnviados, p } = await ho('quero cortina romana na sala 2x1,5 e persiana rolô no quarto 1,2x1,4')
    expect(h.handoff).toBe(false)
    expect(avisosEnviados.length).toBe(1)
    expect(p.r.grupo.length).toBe(1)
    expect(p.r.grupo[0]).toContain('Quer orçamento de cortina romana')
    expect(h.contexto_ia).toContain('A cortina NÃO é com você')
    // a memória do workflow ($getWorkflowStaticData) ficou gravada
    expect(p.r.estado.get(chaveEstado(900))).toBeTruthy()
  })
  it('na sombra o aviso do pedido misto não sai', async () => {
    const { avisosEnviados, p } = await ho('quero cortina romana na sala 2x1,5 e persiana rolô no quarto 1,2x1,4', { modo: 'sombra' })
    expect(avisosEnviados.length).toBe(1)
    expect(p.r.grupo).toEqual([])
  })
  it('cortina de tecido: pergunta o que falta pra equipe', async () => {
    const { h } = await ho('quero orçamento de cortina de linho com trilho')
    expect(h.handoff).toBe(true)
    expect(['pedir_cortina', 'cortina_recebida']).toContain(h.etapa)
  })
})

/** as tabelas que as calculadoras leem, das fixtures de 13/08 */
const TABELAS: Record<string, any[]> = {
  precos_tecidos_vigentes: persiana.tecidos, precos_ferragem_componentes: persiana.componentes, precos_bandos: persiana.bandos,
  precos_bandos_params: persiana.bandoParams, precos_barra_faixas: persiana.barraFaixas, precos_colocacao: persiana.colocacao,
  precos_artigos: persiana.artigos, precos_ph50: persiana.ph50, precos_parametros: persiana.parametros, precos_romana_matriz: persiana.romana,
  precos_motor_estrutura: persiana.motorEstrutura, precos_motor_componentes: persiana.motorComponentes, precos_ferragem_familias: persiana.familias,
  precos_cortina_tecidos: cortina.tecidos, precos_cortina_valores: cortina.valores,
}

describe('Calcular_Orçamento (roteador + calculadoras da foto)', () => {
  it('Romana BK BRANCO 1,70 x 1,20 com bandô, medida final: sai o valor e grava orcamentos_sombrear_ia no ativo', async () => {
    const p = portasFalsas({ modo: 'ativo', tabelas: TABELAS })
    const r = await calcularOrcamento({ modelo: 'Romana', largura: '1.70', altura: '1.20', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: 'Bando Branco', medida_final: 'sim' },
      { identificadorLead: '5511900000000@s.whatsapp.net', modo: 'ativo', p, agora })
    expect(r.erro).not.toBe(true)
    expect(JSON.stringify(r)).toMatch(/\d/)
    expect(p.r.inseridos.map((x) => x.tabela)).toEqual(['orcamentos_sombrear_ia'])
    expect(p.r.inseridos[0].linha.identificador_whats).toBe('5511900000000@s.whatsapp.net')
  })
  it('os 3 motores: a Romana da venda do Fernando sai R$ 677,70 + bandô R$ 195,60 = R$ 873,30, igual ao simulador do dash', async () => {
    const p = portasFalsas({ modo: 'sombra', tabelas: TABELAS })
    const r: any = await calcularOrcamento({ modelo: 'Romana', largura: '1.70', altura: '1.20', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: 'Bando Branco', medida_final: 'sim' },
      { identificadorLead: 'x@s.whatsapp.net', modo: 'sombra', p, agora })
    expect(r.valor).toBeCloseTo(677.7, 2)
    expect(r.opcionais.bando.valor).toBeCloseTo(195.6, 2)
    const dash = simular({ modelo: 'Romana', tecido: 'BK BRANCO', corFerragem: 'BRANCA', largura: 1.7, altura: 1.2, quantidade: 1, acabamento: 'bando_branco', incluirInstalacao: false } as EntradaSim, persiana as unknown as DadosSim) as any
    expect(r.valor + r.opcionais.bando.valor).toBeCloseTo(dash.total4x, 2)
  })
  it('Rolo BK BRANCO 1,20 x 1,40: a tabela vazia com alwaysOutputData (ferragem escada) não para a calculadora, como no n8n', async () => {
    const p = portasFalsas({ modo: 'sombra', tabelas: TABELAS })
    const r: any = await calcularOrcamento({ modelo: 'Rolo', largura: '1.20', altura: '1.40', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: '', medida_final: 'sim' },
      { identificadorLead: 'x@s.whatsapp.net', modo: 'sombra', p, agora })
    expect(r.erro).not.toBe(true)
    expect(r.valor).toBeCloseTo(425.4, 2) // o simulador do dash dá o mesmo R$ 425,40
  })
  it('na sombra o "Create a row" não grava', async () => {
    const p = portasFalsas({ modo: 'sombra', tabelas: TABELAS })
    await calcularOrcamento({ modelo: 'Romana', largura: '1.50', altura: '1.20', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: '' },
      { identificadorLead: 'x@s.whatsapp.net', modo: 'sombra', p, agora })
    expect(p.r.inseridos).toEqual([])
  })
  it('PV e PH 50 percorrem a calculadora até a saída pro agente', async () => {
    const tab = tabelasDaRodada(portasFalsas({ tabelas: TABELAS }))
    for (const [modelo, tecido] of [['PV', 'MAIS BARATO'], ['PH 50', 'Bamboo 50mm 207']]) {
      const c = CALCULADORAS[modelo]
      const item = { Modelo: modelo, Zap: true, Resp: 'Agente IA', Cliente: 'x', 'Modelo de Persiana': modelo, Tecido: tecido, Larg: 1.4, Alt: 1.6, Qtd: 1, 'Cor Ferragem /Motor': '', Acabamentos: 'Sem', ambiente: 'Sala', ambiente_label: 'Sala', ambiente_index: 0, total_ambientes: 1, preco_instalacao_total: 75, instalacao_sob_consulta: false, persiana_grupo: null }
      const out = await rodarCalculadora(c.arquivo, c.fluxo, item, tab)
      expect(out.length, modelo).toBeGreaterThan(0)
    }
  })
  it('tipo de nó desconhecido na calculadora lança (o n8n mudou, refazer a paridade)', async () => {
    const fluxo = JSON.parse(JSON.stringify(CALCULADORAS.PV.fluxo))
    fluxo.nodes.find((n: any) => n.name === 'Edit Fields').type = 'n8n-nodes-base.httpRequest'
    await expect(rodarCalculadora('sub-calc-pv', fluxo, {}, tabelasDaRodada(portasFalsas({ tabelas: TABELAS })))).rejects.toThrow(/não conhece/)
  })
})
