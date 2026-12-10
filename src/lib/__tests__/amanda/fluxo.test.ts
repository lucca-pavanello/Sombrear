/**
 * O orquestrador da Amanda em código (entrada → resposta) de ponta a ponta, com portas falsas: nada de rede.
 * O que importa aqui é o modo (desligado / sombra / ativo) e o formato da Meta (assinatura, janela, celular).
 */
import { describe, expect, it } from 'vitest'
import { entrada, resposta, resgatar } from '../../../../supabase/functions/_amanda/amanda'
import { dividirEmBolhas } from '../../../../supabase/functions/_amanda/bolhas'
import { tratarEntrada, tratarResposta } from '../../../../supabase/functions/_amanda/borda'
import { chaveEstado } from '../../../../supabase/functions/_amanda/handoff'
import { config, criarPortas, type EnvAmanda } from '../../../../supabase/functions/_amanda/portas'
import { CFG, corpo, modeloFalso, portasFalsas, texto } from './apoio'

const env: EnvAmanda = {
  SUPABASE_URL: 'https://projeto.exemplo', SUPABASE_SERVICE_ROLE_KEY: 'x', AMANDA_CHAVE: 'chave-certa', CHATWOOT_URL: 'https://chat.exemplo',
  CHATWOOT_TOKEN: 'x', AMANDA_CAIXAS: '40', AMANDA_CAIXAS_META: '40', META_API_KEY_AGENTE: 'x',
}

type P = ReturnType<typeof portasFalsas>
async function rodada(p: P, b: Record<string, any>) {
  const e = await entrada(b as never, CFG, p)
  if (!e.continuar) return { e, r: null }
  const r = await resposta(b as never, e.continuar, CFG, p)
  return { e, r }
}
const DUAS = 'Oi, Maria! Tudo bem?\n\nMe passa a largura e a altura da janela, por favor?'

describe('modos', () => {
  it('desligado: não lê nada, não empilha, não responde', async () => {
    const p = portasFalsas({ modo: 'desligado', modelo: modeloFalso([texto('oi')]) })
    const { e, r } = await rodada(p, corpo({ content: 'oi' }))
    expect(e.status).toBe('desligado')
    expect(r).toBeNull()
    expect(p.r.textos).toEqual([])
    expect(p.r.leadsCriados).toEqual([])
  })
  it('sombra: roda a Secretaria e guarda o que responderia, sem enviar, sem memória, sem lead, sem CRM', async () => {
    const m = modeloFalso([texto(DUAS)])
    const p = portasFalsas({ modo: 'sombra', modelo: m })
    const { r } = await rodada(p, corpo({ content: 'quero uma persiana' }))
    expect(r?.status).toBe('sombra')
    expect(m.chamadas.length).toBe(1)
    expect(p.r.textos).toEqual([])
    expect(p.r.memoria).toEqual([])
    expect(p.r.leadsCriados).toEqual([])
    expect(p.r.updates).toEqual([])
    const ex = Object.values(p.r.execucoes)[0]
    expect(ex.status).toBe('sombra')
    expect(ex.resposta).toBe(DUAS)
    expect(ex.enviadas).toBe(0)
  })
  it('ativo na caixa da Meta (40): cria o lead, grava a memória e cada bolha sai assinada *Amanda*', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto(DUAS)]) })
    const { r } = await rodada(p, corpo({ content: 'quero uma persiana', conversation: { inbox_id: 40 } }))
    expect(r?.status).toBe('respondida')
    expect(p.r.leadsCriados.length).toBe(1)
    expect(p.r.memoria.length).toBeGreaterThan(0)
    const bolhas = await dividirEmBolhas(DUAS)
    expect(p.r.textos.length).toBe(bolhas.length)
    for (const t of p.r.textos) {
      expect(t.texto.startsWith('*Amanda*\n')).toBe(true)
      expect(t.atributos).toMatchObject({ autor: 'stella_ia' })
    }
  })
  it('caixa 5 (Uazapi da loja, do n8n) nunca, mesmo que alguém a ponha nas duas variáveis', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('Oi!')]) })
    const cfg = { ...CFG, caixas: [5, 40], caixasMeta: [5, 40] }
    const e = await entrada(corpo({ content: 'oi', conversation: { inbox_id: 5 } }) as never, cfg, p)
    expect(e).toMatchObject({ status: 'ignorada', motivo: 'caixa' })
    expect(p.r.textos).toEqual([])
    expect(config({ ...env, AMANDA_CAIXAS: '5,40', AMANDA_CAIXAS_META: '5,40' })).toMatchObject({ caixas: [40], caixasMeta: [40] })
  })
  it('caixa fora de AMANDA_CAIXAS_META é recusada mesmo estando em AMANDA_CAIXAS', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    const e = await entrada(corpo({ conversation: { inbox_id: 41 } }) as never, { ...CFG, caixas: [40, 41] }, p)
    expect(e).toMatchObject({ status: 'ignorada', motivo: 'caixa' })
  })
  it('mensagem sem id do Chatwoot não vira "undefined" (duas sem id não se confundem)', async () => {
    const p = portasFalsas({ modo: 'sombra' })
    const r1 = await entrada(corpo({ id: undefined, content: 'oi' }) as never, CFG, p)
    const r2 = await entrada(corpo({ id: undefined, content: 'tudo bem?' }) as never, CFG, p)
    expect([r1.status, r2.status]).toEqual(['empilhada', 'empilhada'])
  })
  it('caixa fora da lista é ignorada', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    const { e } = await rodada(p, corpo({ conversation: { inbox_id: 99 } }))
    expect(e).toMatchObject({ status: 'ignorada', motivo: 'caixa' })
  })
  it('mensagem repetida (mesmo id do Chatwoot) não roda duas vezes', async () => {
    const p = portasFalsas({ modo: 'sombra' })
    const b = corpo({ content: 'oi' })
    expect((await entrada(b as never, CFG, p)).status).toBe('empilhada')
    expect((await entrada(b as never, CFG, p)).status).toBe('repetida')
  })
})

describe('rajada e interrupção', () => {
  it('só a última mensagem da rajada responde, com as duas juntas', async () => {
    const m = modeloFalso([texto('Certo!')])
    const p = portasFalsas({ modo: 'ativo', modelo: m })
    const b1 = corpo({ content: 'oi' }), b2 = corpo({ content: 'quero persiana' })
    const e1 = await entrada(b1 as never, CFG, p), e2 = await entrada(b2 as never, CFG, p)
    expect((await resposta(b1 as never, e1.continuar!, CFG, p)).status).toBe('nao_sou_a_ultima')
    expect((await resposta(b2 as never, e2.continuar!, CFG, p)).status).toBe('respondida')
    expect(m.chamadas.length).toBe(1)
    expect(JSON.stringify(m.chamadas[0])).toContain('quero persiana')
  })
  it('o cliente escreve no meio das bolhas: para, guarda o que faltou e a próxima rodada sabe', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto(DUAS)]), pendenteDepois: 1 })
    const { r } = await rodada(p, corpo({ content: 'oi' }))
    expect(r?.interrompida).toBe(true)
    expect(p.r.textos.length).toBe(1)
    expect(p.r.estado.get('interrompida:+5511900000000')).toBeTruthy()
  })
})

describe('handoff com as frases fixas', () => {
  it('pedido em andamento no ativo: a frase sai assinada na Meta, sem chamar o modelo, e a etiqueta entra', async () => {
    const m = modeloFalso([texto('não devia ser chamado')])
    const p = portasFalsas({ modo: 'ativo', modelo: m })
    const { r } = await rodada(p, corpo({ content: 'cadê minha persiana? já faz 20 dias', conversation: { inbox_id: 40 } }))
    expect(r?.status).toBe('handoff')
    expect(m.chamadas.length).toBe(0)
    expect(p.r.textos[0].texto).toMatch(/^\*Amanda\*\nOlá, tudo bem com vc\? Por gentileza, deixe o seu nome/)
    expect(p.r.etiquetas.flat()).toContain('aguardando-pedido')
  })
  it('dados do pedido recebidos: o aviso vai pelo canal de avisos (não pela Uazapi da loja)', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    await rodada(p, corpo({ content: 'Maria, pedido 1234', conversation: { labels: ['aguardando-pedido'] } }))
    expect(p.r.grupo.length).toBe(1)
    expect(p.r.grupo[0]).toContain('Aguarda retorno do pedido')
  })
  it('na sombra o handoff fica só no registro', async () => {
    const p = portasFalsas({ modo: 'sombra' })
    const { r } = await rodada(p, corpo({ content: 'cadê minha persiana? já faz 20 dias' }))
    expect(r?.status).toBe('handoff')
    expect(p.r.textos).toEqual([])
    expect(p.r.etiquetas).toEqual([])
    expect(Object.values(p.r.execucoes)[0].enviadas).toBe(0)
  })
})

describe('Meta: janela de 24 h e celular da loja', () => {
  it('janela fechada (can_reply false): nada sai e vira alerta', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('Oi!')]), conversa: { can_reply: false } })
    const { r } = await rodada(p, corpo({ content: 'oi', conversation: { inbox_id: 40 } }))
    expect(r?.status).toBe('erro')
    expect(p.r.textos).toEqual([])
    expect(p.r.alertas.join()).toContain('janela de 24 h')
    // resposta que não sai não entra na memória
    expect(p.r.memoria).toEqual([])
  })
  it('sem conseguir ler a conversa no Chatwoot: na Meta conta como janela fechada, com alerta que diz isso', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('Oi!')]), conversa: null })
    const { r } = await rodada(p, corpo({ content: 'oi' }))
    expect(r?.status).toBe('erro')
    expect(p.r.textos).toEqual([])
    expect(p.r.memoria).toEqual([])
    expect(p.r.alertas.join()).toContain('não consegui conferir a janela')
  })
  it('a equipe respondeu pelo app do celular (external_echo): etiqueta humano e tira as de espera', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    const e = await entrada(corpo({
      message_type: 'outgoing', content: 'oi, aqui é a Thaís', sender: { id: 12, name: 'Loja' },
      content_attributes: { external_echo: true }, conversation: { inbox_id: 40, labels: ['aguardando-pedido', 'vip'] },
    }) as never, CFG, p)
    expect(e.status).toBe('equipe_no_celular')
    expect(p.r.etiquetas).toEqual([['vip', 'humano']])
  })
  it('a própria Amanda saindo não pausa', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    const e = await entrada(corpo({ message_type: 'outgoing', content: 'Oi!', sender: { id: CFG.usuarioIa }, content_attributes: { external_echo: true } }) as never, CFG, p)
    expect(e.status).toBe('saida')
    expect(p.r.etiquetas).toEqual([])
  })
  it('conversa com etiqueta humano: a IA só observa', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('Oi!')]) })
    const { e } = await rodada(p, corpo({ content: 'oi', conversation: { labels: ['humano'] } }))
    expect(e.status).toBe('com_a_equipe')
    expect(p.r.textos).toEqual([])
  })
  it('ia_responde = 0: a IA só observa', async () => {
    const p = portasFalsas({ modo: 'ativo', iaResponde: '0' })
    expect((await entrada(corpo({ content: 'oi' }) as never, CFG, p)).status).toBe('ia_observando')
  })
})

describe('marcadores de mídia', () => {
  it('[MIDIA_BANDO]: as 2 fotos e o áudio do bandô vão como anexo pelo Chatwoot', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('Olha o bandô:\n\n[MIDIA_BANDO]')]) })
    await rodada(p, corpo({ content: 'o que é bandô?' }))
    expect(p.r.arquivos).toEqual(['bando1.jpg', 'bando2.jpg', 'bando_audio.ogg'])
  })
  it('[MIDIA_INSTALACAO]: o áudio da instalação vai como anexo', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('[MIDIA_INSTALACAO]')]) })
    await rodada(p, corpo({ content: 'como é a instalação?' }))
    expect(p.r.arquivos).toEqual(['instalacao_audio.ogg'])
  })
  it('[MIDIA_MODELO:...] sem foto ativa cadastrada: não envia nada e não quebra', async () => {
    const p = portasFalsas({ modo: 'ativo', modelo: modeloFalso([texto('[MIDIA_MODELO:Rolo:BK BRANCO:]')]) })
    const { r } = await rodada(p, corpo({ content: 'tem foto?' }))
    expect(r?.status).toBe('respondida')
    expect(p.r.arquivos).toEqual([])
  })
})

describe('resgate (mensagem da IA que não saiu)', () => {
  const agoraS = Math.floor(new Date('2026-11-28T15:00:00Z').getTime() / 1000)
  const falhou = (id: number, extra: Record<string, unknown> = {}) => ({ id, message_type: 1, status: 'failed', content: 'Oi! Me passa a medida?', created_at: agoraS - 30, ...extra })
  const aviso = corpo({ message_type: 'outgoing', content: 'Message could not be sent' })
  it('reenvia a que falhou, uma vez, marcada como resgate', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    p.chatwoot.mensagens = async () => [falhou(1)]
    expect(await resgatar(aviso as never, CFG, p)).toBe(1)
    expect(p.r.textos[0].atributos).toMatchObject({ resgate: true })
    expect(await resgatar(aviso as never, CFG, p)).toBe(0)
  })
  it('na Meta com a janela fechada não reenvia (senão falharia de novo e entraria em ciclo a cada 12 s)', async () => {
    const p = portasFalsas({ modo: 'ativo', conversa: { can_reply: false } })
    p.chatwoot.mensagens = async () => [falhou(1)]
    expect(await resgatar(aviso as never, CFG, p)).toBe(0)
    expect(p.r.textos).toEqual([])
  })
  it('um reenvio que também falhou (content_attributes.resgate) não é reenviado de novo', async () => {
    const p = portasFalsas({ modo: 'ativo' })
    p.chatwoot.mensagens = async () => [falhou(2, { content_attributes: { resgate: true, autor: 'stella_ia' } })]
    expect(await resgatar(aviso as never, CFG, p)).toBe(0)
    expect(p.r.textos).toEqual([])
  })
})

describe('ia_responde (config_automacoes) pelas portas de verdade', () => {
  const comResposta = (r: () => Response | Promise<Response>) => criarPortas(env, (async () => r()) as unknown as typeof fetch)
  it('erro de leitura = IA desligada ("0"), nunca ligada', async () => {
    expect(await comResposta(() => new Response('erro', { status: 500 })).banco.iaResponde()).toBe('0')
    expect(await comResposta(() => { throw new Error('rede') }).banco.iaResponde()).toBe('0')
  })
  it('sem linha = ligada ("1"), igual ao coalesce(max(valor), \'1\') do n8n', async () => {
    expect(await comResposta(() => new Response('[]')).banco.iaResponde()).toBe('1')
  })
  it('com várias linhas vale o maior, como o max() do n8n', async () => {
    expect(await comResposta(() => new Response(JSON.stringify([{ valor: '0' }, { valor: '1' }]))).banco.iaResponde()).toBe('1')
    expect(await comResposta(() => new Response(JSON.stringify([{ valor: '0' }]))).banco.iaResponde()).toBe('0')
  })
})

describe('estado do handoff por conversa', () => {
  it('cada conversa grava a própria linha (n8n_global:<conversa>), sem disputar uma linha global', async () => {
    const p = portasFalsas({ modo: 'sombra' })
    // lavagem de cortina grava o serviço na memória do workflow (o pedido misto de cortina saiu em 10/12)
    const msg = 'quero fazer a lavagem das cortinas da sala'
    await rodada(p, corpo({ content: msg, conversation: { id: 900 } }))
    await rodada(p, corpo({ content: msg, sender: { id: 78, name: 'Ana Teste', phone_number: '+5511900000001' }, conversation: { id: 901 } }))
    expect([...p.r.estado.keys()].filter((k) => k.startsWith('n8n_global')).sort()).toEqual([chaveEstado(900), chaveEstado(901)])
    expect(Object.keys(p.r.estado.get(chaveEstado(900))!.valor as object).every((k) => k.endsWith('_900'))).toBe(true)
  })
})

describe('borda (edge functions)', () => {
  it('chave errada na entrada: 401 e nada roda', async () => {
    const tarefas: Promise<unknown>[] = []
    const res = await tratarEntrada(new Request('https://f/amanda-entrada?chave=errada', { method: 'POST', body: '{}' }), env, (t) => tarefas.push(t), fetch, portasFalsas())
    expect(res.status).toBe(401)
    expect(tarefas).toEqual([])
  })
  it('chave certa: 200 na hora e, depois da junção, chama a amanda-resposta com a chave no cabeçalho', async () => {
    const tarefas: Promise<unknown>[] = []
    const chamadas: { url: string; init: RequestInit }[] = []
    const f = (async (url: string, init: RequestInit) => { chamadas.push({ url, init }); return new Response('{}') }) as unknown as typeof fetch
    const p = portasFalsas({ modo: 'sombra' })
    const res = await tratarEntrada(new Request('https://f/amanda-entrada?chave=chave-certa', { method: 'POST', body: JSON.stringify(corpo({ content: 'oi' })) }), env, (t) => tarefas.push(t), f, p)
    expect(res.status).toBe(200)
    await Promise.all(tarefas)
    expect(chamadas.length).toBe(1)
    expect(chamadas[0].url).toBe('https://projeto.exemplo/functions/v1/amanda-resposta')
    expect((chamadas[0].init.headers as Record<string, string>)['x-amanda-chave']).toBe('chave-certa')
  })
  it('a amanda-resposta respondeu erro (ou a rede caiu): vira alerta, registrado em amanda_avisos e no log', async () => {
    for (const f of [
      (async () => new Response('boom', { status: 503 })) as unknown as typeof fetch,
      (async () => { throw new Error('rede caiu') }) as unknown as typeof fetch,
    ]) {
      const tarefas: Promise<unknown>[] = []
      const p = portasFalsas({ modo: 'sombra' })
      const erro = console.error
      const logado: unknown[] = []
      console.error = (...a: unknown[]) => { logado.push(a.join(' ')) }
      try {
        await tratarEntrada(new Request('https://f/amanda-entrada?chave=chave-certa', { method: 'POST', body: JSON.stringify(corpo({ content: 'oi' })) }), env, (t) => tarefas.push(t), f, p)
        await Promise.all(tarefas)
      } finally { console.error = erro }
      expect(p.r.alertas.join()).toMatch(/amanda-resposta não foi chamada \((HTTP 503|rede caiu)\)/)
      expect(logado.join()).toContain('amanda-resposta não foi chamada')
    }
  })
  it('resposta sem a chave no cabeçalho: 401', async () => {
    const res = await tratarResposta(new Request('https://f/amanda-resposta', { method: 'POST', body: '{}' }), env, () => {}, fetch, portasFalsas())
    expect(res.status).toBe(401)
  })
})
