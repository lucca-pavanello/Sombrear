/**
 * A conversa de teste da sub-aba "Testar IA" (edge function amanda-teste): responde pelo mesmo caminho da Amanda
 * e, por construção, não envia nada nem escreve fora de amanda_teste_feedback.
 */
import { describe, expect, it } from 'vitest'
import { blocoCorrecoes, memoriaDoTeste, portasDeTeste, rodadaDeTeste, ultimaDoCliente, type EstadoTeste } from '../../../../supabase/functions/_amanda/teste'
import { estadoDoPedido, tratarTeste } from '../../../../supabase/functions/_amanda/bordaTeste'
import { modeloFalso, texto } from './apoio'
import persiana from '../fixtures/precos-persiana.json'

const agora = new Date('2026-12-10T15:00:00Z')
const VAZIO: EstadoTeste = { etiquetas: [], memoria: {} }
/** as tabelas que as calculadoras leem, das fixtures de 13/08 (as mesmas do handoff-orcamento.test.ts) */
const TABELAS: Record<string, any[]> = {
  precos_tecidos_vigentes: persiana.tecidos, precos_ferragem_componentes: persiana.componentes, precos_bandos: persiana.bandos,
  precos_bandos_params: persiana.bandoParams, precos_barra_faixas: persiana.barraFaixas, precos_colocacao: persiana.colocacao,
  precos_artigos: persiana.artigos, precos_ph50: persiana.ph50, precos_parametros: persiana.parametros, precos_romana_matriz: persiana.romana,
  precos_motor_estrutura: persiana.motorEstrutura, precos_motor_componentes: persiana.motorComponentes, precos_ferragem_familias: persiana.familias,
}
const lerTabela = async (nome: string) => TABELAS[nome.split('?')[0]] ?? []
const semCompletar = async () => { throw new Error('não era pra chamar o sub-agente') }

function rodada(o: { mensagem: string; fila?: ReturnType<typeof texto>[]; estado?: EstadoTeste; historico?: any[]; correcoes?: any[] }) {
  const modelo = modeloFalso(o.fila ?? [texto('Oi! Tudo bem?\n\nMe passa a largura e a altura, por favor?')])
  return rodadaDeTeste({
    historico: o.historico ?? [], mensagem: o.mensagem, estado: o.estado ?? VAZIO, correcoes: o.correcoes ?? [], agora, modelo, completar: semCompletar as never, lerTabela,
  }).then((r) => ({ r, modelo }))
}

describe('rodada de teste', () => {
  it('mensagem comum: a Secretaria responde com o prompt vivo e as bolhas saem divididas', async () => {
    const { r, modelo } = await rodada({ mensagem: 'oi, quero uma persiana' })
    expect(r.fixa).toBe(false)
    expect(r.bolhas).toEqual(['Oi! Tudo bem?', 'Me passa a largura e a altura, por favor?'])
    expect(r.com_equipe).toBe(false)
    expect(modelo.chamadas).toHaveLength(1)
    expect(modelo.chamadas[0].sistema.length).toBeGreaterThan(10_000)
    expect(modelo.chamadas[0].mensagens.at(-1).content).toContain('MENSAGEM DO CLIENTE AGORA:\noi, quero uma persiana')
    // a API do modelo recusa nome com acento (400): vai como o n8n manda
    const nomes = modelo.chamadas[0].ferramentas.map((f: any) => f.name)
    expect(nomes).toContain('Calcular_Or_amento')
    for (const n of nomes) expect(n).toMatch(/^[a-zA-Z0-9_-]+$/)
  })

  it('frase fixa do handoff: não chama o modelo, marca a resposta como pronta e guarda a etiqueta pra próxima rodada', async () => {
    const { r, modelo } = await rodada({ mensagem: 'cadê minha persiana? já faz 20 dias' })
    expect(modelo.chamadas).toHaveLength(0)
    expect(r.fixa).toBe(true)
    expect(r.bolhas[0]).toContain('deixe o seu nome e o número do pedido')
    expect(r.acoes[0].nome).toBe('frase_fixa')
    expect(r.estado.etiquetas).toContain('aguardando-pedido')
    expect(r.com_equipe).toBe(false)

    const depois = await rodada({ mensagem: 'Maria, pedido 1234', estado: r.estado })
    expect(depois.r.com_equipe).toBe(true)
    expect(depois.r.acoes.map((a) => a.nome)).toEqual(['frase_fixa', 'avisar_grupo', 'passar_para_equipe'])
    expect(depois.modelo.chamadas).toHaveLength(0)
  })

  it('o estado que entra não é mutado (a tela guarda o dela)', async () => {
    const estado: EstadoTeste = { etiquetas: [], memoria: {} }
    await rodada({ mensagem: 'cadê minha persiana? já faz 20 dias', estado })
    expect(estado).toEqual({ etiquetas: [], memoria: {} })
  })

  it('orçamento: a ferramenta roda as calculadoras vivas sobre as tabelas lidas e vira ação na tela', async () => {
    const chamada = { texto: '', uso: { entrada: 1, saida: 1 }, chamadas: [{ id: 'c1', nome: 'Calcular_Or_amento', args: JSON.stringify({ modelo: 'Rolo', largura: '1.20', altura: '1.40', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: '', medida_final: 'sim' }) }] }
    const { r, modelo } = await rodada({ mensagem: 'quanto fica um rolô blackout branco 1,20 x 1,40?', fila: [chamada, texto('Fica R$ 425,40.')] })
    expect(r.acoes).toEqual([{ nome: 'Calcular_Orçamento', args: expect.objectContaining({ modelo: 'Rolo', largura: '1.20' }) }])
    expect(r.acoes[0].args.falhou).toBeUndefined()
    const resultado = modelo.chamadas[1].mensagens.at(-1).content
    expect(resultado).toContain('425.4')
    expect(r.bolhas).toEqual(['Fica R$ 425,40.'])
  })

  it('marcador de mídia vira linha 📎 e ação: no teste nada é baixado nem enviado', async () => {
    const { r } = await rodada({ mensagem: 'como é o bandô?', fila: [texto('Olha como fica:\n\n[MIDIA_BANDO]')] })
    expect(r.bolhas).toEqual(['Olha como fica:', '📎 Fotos e áudio do bandô'])
    expect(r.acoes).toEqual([{ nome: 'enviar_midia', args: { tipo: 'bando' } }])
  })

  it('correções: entram no fim do sistema e coladas na mensagem da rodada', async () => {
    const correcoes = [{ id: 7, comentario: 'Não ofereça motorizado sem o cliente pedir.', resposta: 'Quer motorizada?', cliente: 'quero um rolô' }]
    const { modelo } = await rodada({ mensagem: 'quero um rolô', correcoes })
    expect(modelo.chamadas[0].sistema).toMatch(/# CORREÇÕES DA EQUIPE DA SOMBREAR[\s\S]*Não ofereça motorizado/)
    expect(modelo.chamadas[0].mensagens.at(-1).content).toContain('Correção da equipe: Não ofereça motorizado sem o cliente pedir.')
  })
})

describe('memória e correções', () => {
  it('a memória do teste pula a frase fixa e a mensagem que a provocou', () => {
    const m = memoriaDoTeste([
      { autor: 'cliente', texto: 'oi' }, { autor: 'agente', texto: 'Oi! Como posso ajudar?' },
      { autor: 'cliente', texto: 'cadê meu pedido?' }, { autor: 'agente', texto: 'deixe o seu nome', fixa: true },
      { autor: 'cliente', texto: 'sem resposta ainda' },
    ])
    expect(m.map((l) => l.message.type)).toEqual(['human', 'ai'])
    expect(m[0].message.content).toContain('MENSAGEM DO CLIENTE AGORA:\noi')
    expect(m[1].message.content).toBe('Oi! Como posso ajudar?')
  })
  it('bloco: sem correção com texto, vazio; com várias, em ordem de chegada e a resposta marcada como "não repita"', () => {
    expect(blocoCorrecoes([])).toBe('')
    expect(blocoCorrecoes([{ id: 1, comentario: '  ', resposta: 'x', cliente: '' }])).toBe('')
    const b = blocoCorrecoes([{ id: 9, comentario: 'segunda-que-chegou', resposta: 'r9', cliente: 'c9' }, { id: 3, comentario: 'primeira-que-chegou', resposta: 'r3', cliente: '' }])
    expect(b.indexOf('primeira-que-chegou')).toBeLessThan(b.indexOf('segunda-que-chegou'))
    expect(b).toContain('1) Resposta corrigida (não repita): "r3".')
    expect(b).toContain('2) Cliente escreveu: "c9". Resposta corrigida (não repita): "r9".')
  })
  it('última fala do cliente da conversa gravada', () => {
    expect(ultimaDoCliente([{ autor: 'cliente', texto: 'a' }, { autor: 'agente', texto: 'b' }, { autor: 'cliente', texto: 'c' }, { autor: 'agente', texto: 'd' }])).toBe('c')
    expect(ultimaDoCliente(null)).toBe('')
  })
})

describe('portas do teste: nenhuma escrita, nenhum envio', () => {
  const p = portasDeTeste({ modelo: modeloFalso([]), completar: semCompletar as never, lerTabela, estado: { etiquetas: [], memoria: {} }, agora })
  it('tudo que envia ou grava lança', async () => {
    await expect(p.chatwoot.enviarTexto(1, 1, 'oi', {})).rejects.toThrow(/o teste não/)
    await expect(p.chatwoot.etiquetar(1, 1, ['humano'])).rejects.toThrow(/o teste não/)
    await expect(p.banco.inserir('orcamentos_sombrear_ia', {})).rejects.toThrow(/o teste não/)
    await expect(p.banco.criarLead({})).rejects.toThrow(/o teste não/)
    await expect(p.banco.atualizarLead('id=eq.1', {})).rejects.toThrow(/o teste não/)
    await expect(p.banco.memoria.gravar('x', [])).rejects.toThrow(/o teste não/)
    await expect(p.banco.execucao.abrir({} as never)).rejects.toThrow(/o teste não/)
    await expect(p.avisos.grupo('x', 'y')).rejects.toThrow(/o teste não/)
    await expect(p.avisos.alerta('x')).rejects.toThrow(/o teste não/)
  })
  it('só lê tabela de preço e foto de modelo', async () => {
    await expect(p.banco.tabela('crm_sombrear_ia')).rejects.toThrow(/não lê a tabela crm_sombrear_ia/)
    await expect(p.banco.tabela('orcamentos')).rejects.toThrow(/não lê/)
    await expect(p.banco.tabela('profiles?select=*')).rejects.toThrow(/não lê/)
    expect(Array.isArray(await p.banco.tabela('precos_colocacao'))).toBe(true)
    expect(Array.isArray(await p.banco.tabela('modelo_fotos_referencia?modelo=eq.Rolo&ativo=eq.true'))).toBe(true)
  })
  it('modo é sempre sombra e o cliente é sempre novo', async () => {
    expect(await p.banco.modo()).toBe('sombra')
    expect(await p.banco.lead('5511')).toBeNull()
  })
})

// ── a borda: quem pode, e o que ela toca na rede ─────────────────────────────
const env = { SUPABASE_URL: 'https://projeto.exemplo', SUPABASE_SERVICE_ROLE_KEY: 'servico', META_API_KEY: 'chave-do-dash' }
const UID = '11111111-2222-3333-4444-555555555555'
type Chamada = { metodo: string; url: string; corpo: any }

function rede(o: { perfil?: Record<string, unknown> | null; correcoes?: Record<string, unknown>[] } = {}) {
  const chamadas: Chamada[] = []
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })
  const f = (async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entrada), metodo = init.method ?? 'GET'
    chamadas.push({ metodo, url, corpo: typeof init.body === 'string' ? JSON.parse(init.body) : null })
    if (url.includes('/auth/v1/user')) return (init.headers as any).Authorization === 'Bearer token-valido-de-teste-123' ? json({ id: UID }) : json({}, 401)
    if (url.includes('/rest/v1/profiles')) return json(o.perfil === null ? [] : [o.perfil ?? { approved: true, is_admin: false, pode_agente_ia: true, email: 'equipe@exemplo.com', full_name: 'Thaís' }])
    if (url.includes('/rest/v1/amanda_teste_feedback')) return metodo === 'GET' ? json(o.correcoes ?? []) : new Response(null, { status: 204 })
    const tabela = url.match(/\/rest\/v1\/(precos_[a-z0-9_]+)/)?.[1]
    if (tabela && metodo === 'GET') return json(TABELAS[tabela] ?? [])
    return json({ erro: 'chamada inesperada' }, 500)
  }) as typeof fetch
  return { f, chamadas }
}
const pedido = (corpo: unknown, token = 'token-valido-de-teste-123') =>
  new Request('https://projeto.exemplo/functions/v1/amanda-teste', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(corpo) })
const opcoes = (fila: any[]) => ({ adminEmail: 'dono@exemplo.com', modelo: () => modeloFalso(fila), completar: semCompletar as never })

describe('borda (amanda-teste)', () => {
  it('sem sessão: 401; sem pode_agente_ia: 403; não aprovado: 403', async () => {
    expect((await tratarTeste(pedido({ acao: 'correcoes' }, 'curto'), env, opcoes([]), rede().f)).status).toBe(401)
    const semAcesso = rede({ perfil: { approved: true, is_admin: false, pode_agente_ia: false, email: 'x@exemplo.com' } })
    expect((await tratarTeste(pedido({ acao: 'correcoes' }), env, opcoes([]), semAcesso.f)).status).toBe(403)
    const pendente = rede({ perfil: { approved: false, is_admin: true, pode_agente_ia: true, email: 'x@exemplo.com' } })
    expect((await tratarTeste(pedido({ acao: 'correcoes' }), env, opcoes([]), pendente.f)).status).toBe(403)
  })

  it('responder com orçamento: só lê (auth, perfil, correções, preços); nenhuma escrita, nenhum Chatwoot, Uazapi ou CRM', async () => {
    const { f, chamadas } = rede({ correcoes: [{ id: 1, comentario: 'Fale "persiana rolô", não "rolo".', resposta: 'O rolo fica...', conversa: [{ autor: 'cliente', texto: 'oi' }] }] })
    const chamada = { texto: '', uso: { entrada: 1, saida: 1 }, chamadas: [{ id: 'c1', nome: 'Calcular_Or_amento', args: JSON.stringify({ modelo: 'Rolo', largura: '1.20', altura: '1.40', tecido: 'BK BRANCO', ambiente: 'Sala', quantidade: 1, acabamento: '', medida_final: 'sim' }) }] }
    const r = await tratarTeste(pedido({ acao: 'responder', sessao_id: 's1', historico: [], mensagem: 'quanto fica um rolô 1,20 x 1,40?' }), env, opcoes([chamada, texto('Fica R$ 425,40.')]), f)
    const corpo = await r.json()
    expect(r.status).toBe(200)
    expect(corpo).toMatchObject({ ok: true, bolhas: ['Fica R$ 425,40.'], fixa: false, com_equipe: false, correcoes: 1 })
    expect(chamadas.filter((c) => c.metodo !== 'GET')).toEqual([])
    expect(chamadas.every((c) => c.url.startsWith('https://projeto.exemplo/'))).toBe(true)
    const tocadas = new Set(chamadas.map((c) => c.url.match(/\/(?:rest|auth)\/v1\/([a-z0-9_]+)/)?.[1]))
    for (const t of tocadas) expect(t).toMatch(/^(user|profiles|amanda_teste_feedback|precos_[a-z0-9_]+)$/)
  })

  it('feedback: a única escrita é uma linha em amanda_teste_feedback, com quem marcou e a versão do prompt', async () => {
    const { f, chamadas } = rede()
    const r = await tratarTeste(pedido({ acao: 'feedback', sessao_id: 's1', nota: 'corrigir', comentario: 'O prazo é 15 dias.', conversa: [{ autor: 'cliente', texto: 'qual o prazo?' }, { autor: 'agente', texto: '30 dias' }], resposta: '30 dias' }), env, opcoes([]), f)
    expect((await r.json()).ok).toBe(true)
    const escritas = chamadas.filter((c) => c.metodo !== 'GET')
    expect(escritas).toHaveLength(1)
    expect(escritas[0].url).toBe('https://projeto.exemplo/rest/v1/amanda_teste_feedback')
    expect(escritas[0].corpo).toMatchObject({ user_id: UID, autor: 'Thaís', nota: 'corrigir', comentario: 'O prazo é 15 dias.', resposta: '30 dias' })
    expect(escritas[0].corpo.versao).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('corrigir sem dizer o que está errado é recusado', async () => {
    const r = await tratarTeste(pedido({ acao: 'feedback', sessao_id: 's1', nota: 'corrigir', comentario: ' ', conversa: [], resposta: 'x' }), env, opcoes([]), rede().f)
    expect(r.status).toBe(400)
  })

  it('tirar correção: qualquer um com acesso; marcar como aplicada: só admin', async () => {
    const comum = rede()
    expect((await tratarTeste(pedido({ acao: 'incorporar', id: 3 }), env, opcoes([]), comum.f)).status).toBe(403)
    expect(comum.chamadas.filter((c) => c.metodo !== 'GET')).toEqual([])
    expect((await tratarTeste(pedido({ acao: 'tirar_correcao', id: 3 }), env, opcoes([]), comum.f)).status).toBe(200)
    expect(comum.chamadas[comum.chamadas.length - 1]).toMatchObject({ metodo: 'PATCH', url: 'https://projeto.exemplo/rest/v1/amanda_teste_feedback?id=eq.3&nota=eq.corrigir' })
    expect(Object.keys(comum.chamadas[comum.chamadas.length - 1]!.corpo)).toEqual(['retirada_em'])

    const admin = rede({ perfil: { approved: true, is_admin: true, pode_agente_ia: false, email: 'dono@exemplo.com' } })
    expect((await tratarTeste(pedido({ acao: 'incorporar', id: 3 }), env, opcoes([]), admin.f)).status).toBe(200)
    expect(admin.chamadas[admin.chamadas.length - 1]!.corpo).toMatchObject({ incorporada_por: 'dono@exemplo.com' })
  })

  it('conversa no limite de turnos: 429, sem chamar o modelo', async () => {
    const historico = Array.from({ length: 30 }, () => [{ autor: 'cliente', texto: 'oi' }, { autor: 'agente', texto: 'oi' }]).flat()
    const r = await tratarTeste(pedido({ acao: 'responder', sessao_id: 's1', historico, mensagem: 'oi' }), env, opcoes([]), rede().f)
    expect(r.status).toBe(429)
  })

  it('sem chave do modelo: 502 com frase pra tela', async () => {
    const r = await tratarTeste(pedido({ acao: 'responder', sessao_id: 's1', historico: [], mensagem: 'oi' }), { ...env, META_API_KEY: '' }, { adminEmail: 'dono@exemplo.com' }, rede().f)
    expect(r.status).toBe(502)
  })

  it('estado que a tela devolve: fora do formato vira vazio', () => {
    expect(estadoDoPedido(null)).toEqual({ etiquetas: [], memoria: {} })
    expect(estadoDoPedido({ etiquetas: ['aguardando-pedido', 7, 'x'.repeat(61)], memoria: ['não é objeto'] })).toEqual({ etiquetas: ['aguardando-pedido'], memoria: {} })
    expect(estadoDoPedido({ etiquetas: [], memoria: { a: 'x'.repeat(9000) } }).memoria).toEqual({})
  })
})
