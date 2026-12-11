import { describe, expect, it } from 'vitest'
import { conversaDoFeedback, dataDaVersao, ehImagemSegura, estadoDaResposta, foiPraEquipe, fraseDaAcao, msgDaResposta, turnosDe, type Msg } from '@/lib/testarIA/conversa'

const cliente = (t: string, extra: Partial<Msg> = {}): Msg => ({ id: t, autor: 'cliente', bolhas: [t], ...extra })
const agente = (bolhas: string[], extra: Partial<Msg> = {}): Msg => ({ id: bolhas.join(), autor: 'agente', bolhas, ...extra })

describe('histórico que vai pra function', () => {
  it('a fala da Amanda volta crua (saida), não as bolhas com a linha 📎', () => {
    const msgs = [cliente('como é o bandô?'), agente(['Olha:', '📎 Fotos e áudio do bandô'], { saida: 'Olha:\n\n[MIDIA_BANDO]' })]
    expect(turnosDe(msgs)).toEqual([{ autor: 'cliente', texto: 'como é o bandô?' }, { autor: 'agente', texto: 'Olha:\n\n[MIDIA_BANDO]' }])
  })
  it('frase pronta leva a marca; mensagem que deu erro não entra', () => {
    const msgs = [cliente('cadê meu pedido?'), agente(['deixe o nome'], { saida: 'deixe o nome', fixa: true }), cliente('oi', { erro: 'A IA não respondeu.' })]
    expect(turnosDe(msgs)).toEqual([{ autor: 'cliente', texto: 'cadê meu pedido?' }, { autor: 'agente', texto: 'deixe o nome', fixa: true }])
  })
  it('o feedback leva a conversa como foi lida, até a resposta avaliada', () => {
    const msgs = [cliente('oi'), agente(['Oi!', 'Tudo bem?'], { saida: 'Oi!\n\nTudo bem?' }), cliente('quanto custa?'), agente(['Depende.'])]
    expect(conversaDoFeedback(msgs, 1)).toEqual([{ autor: 'cliente', texto: 'oi' }, { autor: 'agente', texto: 'Oi!\nTudo bem?' }])
  })
})

describe('resposta da function', () => {
  it('fica só o que tem o formato certo; imagem só https', () => {
    const m = msgDaResposta({ bolhas: ['oi', 7], saida: 'oi', fixa: 'sim', acoes: [{ nome: 'x', args: {} }, { nome: 'sem-args' }, null], imagens: ['https://a.b/c.jpg', 'javascript:alert(1)', 'data:image/png;base64,xx'] }, 'id1')
    expect(m).toEqual({ id: 'id1', autor: 'agente', bolhas: ['oi'], saida: 'oi', fixa: false, acoes: [{ nome: 'x', args: {} }], imagens: ['https://a.b/c.jpg'] })
    expect(ehImagemSegura('http://a.b/c.jpg')).toBe(false)
  })
  it('estado: o novo quando veio inteiro, senão o anterior', () => {
    const antes = { etiquetas: ['a'], memoria: {} }
    expect(estadoDaResposta({ estado: { etiquetas: ['b', 3], memoria: { k: 1 } } }, antes)).toEqual({ etiquetas: ['b'], memoria: { k: 1 } })
    expect(estadoDaResposta({}, antes)).toBe(antes)
  })
  it('conversa que foi pra equipe trava o teste', () => {
    expect(foiPraEquipe([agente(['ok'], { acoes: [{ nome: 'Calcular_Orçamento', args: {} }] })])).toBe(false)
    expect(foiPraEquipe([agente(['ok'], { acoes: [{ nome: 'passar_para_equipe', args: {} }] })])).toBe(true)
  })
})

describe('frase de cada ação', () => {
  it('orçamento com o que foi pedido', () => {
    expect(fraseDaAcao({ nome: 'Calcular_Orçamento', args: { modelo: 'Rolo', largura: '1.20', altura: '1.50', tecido: 'BK BRANCO', quantidade: 2 } }))
      .toBe('Calculou o orçamento: Rolo · 1.20 x 1.50 · BK BRANCO · 2 un.')
    expect(fraseDaAcao({ nome: 'Calcular_Orçamento', args: { modelo: 'Rolo', falhou: true } })).toBe('Tentou calcular o orçamento e não conseguiu (Rolo)')
  })
  it('consultas, mídia, aviso e passagem', () => {
    expect(fraseDaAcao({ nome: 'Catalogo_Sombrear', args: { pergunta_do_cliente: 'x' } })).toBe('Consultou o catálogo')
    expect(fraseDaAcao({ nome: 'enviar_midia', args: { tipo: 'bando' } })).toBe('No WhatsApp, enviaria as fotos e o áudio do bandô')
    expect(fraseDaAcao({ nome: 'enviar_midia', args: { tipo: 'modelo', modelo: 'Double', sem_foto: true } })).toContain('não há foto cadastrada')
    expect(fraseDaAcao({ nome: 'avisar_grupo', args: { texto: 'Cliente\naguarda' } })).toBe('No WhatsApp, avisaria o grupo da equipe: "Cliente aguarda"')
    expect(fraseDaAcao({ nome: 'passar_para_equipe', args: {} })).toBe('No WhatsApp, passaria a conversa pra equipe')
    expect(fraseDaAcao({ nome: 'outra', args: {} })).toBe('No WhatsApp, chamaria outra')
  })
})

describe('data da cópia do prompt', () => {
  it('no fuso da loja; vazia quando não veio', () => {
    expect(dataDaVersao('2026-12-10T19:44:47.360Z')).toBe('10/12 às 16:44')
    expect(dataDaVersao(undefined)).toBe('')
    expect(dataDaVersao('lixo')).toBe('')
  })
})
