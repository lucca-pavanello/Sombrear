/**
 * A function `conversas` (supabase/functions/conversas) com Chatwoot e banco de mentira: nada
 * aqui toca produção. O que importa provar é a ORDEM: a IA pausa antes de a mensagem sair, e
 * mensagem que não vai sair não deixa rastro errado.
 */
import { describe, expect, it } from 'vitest'
import { agentes, apagarEtiqueta, atribuir, type Caixa, encerrar, enviar, esquecerAgentes, etiquetar, ia, modelos, type Deps, type Quem } from '../../../supabase/functions/conversas/acoes'
import { comIA, ETIQUETAS_DA_AMANDA, etiquetasDaResposta, lerPedido, recusaDoArquivo, TETO_ENVIO } from '../../../supabase/functions/conversas/pedido'
import { DA_AMANDA } from '@/lib/conversas/etiquetas'
import type { EstadoConversa, LinhaMensagem } from '../../../supabase/functions/mensagens-chatwoot/mapear'

let QUEM: Quem = { id: 'user-1', nome: 'Thais', remetente: null }

/** Chatwoot em memória: uma conversa, com as etiquetas e o status que os testes mexem */
function chatwootFalso(o: {
  inbox?: number; status?: string; etiquetas?: string[]; falhar?: (metodo: string, caminho: string) => boolean
  /** caixas_whatsapp; padrão: só a 5, Uazapi */
  caixas?: [number, Caixa][]
  /** o `can_reply` do Chatwoot (janela de 24 h da Meta) */
  podeResponder?: boolean
  templates?: unknown[]
  /** o que conversas_estado diz ter a etiqueta (apagar) */
  comEtiqueta?: number[]
  /** quem atende a conversa 356 (meta.assignee) */
  atendente?: number | null
  /** GET /inbox_members/:caixa */
  membros?: Record<number, { id: number; name: string; available_name?: string; email?: string }[]>
  /** GET /conversations?...assignee_type=assigned, por página */
  atribuidasPorPagina?: { id: number; meta: { assignee: { id: number; name: string } } }[][]
  /** o POST .../assignments responde mas não grava (Chatwoot fora do ar no meio) */
  naoGrava?: boolean
} = {}) {
  const catalogoApagado: string[] = []
  const chamadas: string[] = []
  let etiquetas = [...(o.etiquetas ?? [])]
  let status = o.status ?? 'open'
  const mensagens: LinhaMensagem[] = []
  const estados: EstadoConversa[] = []
  const formularios: FormData[] = []
  const corpos: any[] = []
  const porAtendente: string[] = []
  let atendenteAtual = o.atendente ?? null
  const responder = (metodo: string, caminho: string, corpo?: any, atendente = false) => {
    chamadas.push(`${metodo} ${caminho}`)
    if (atendente) porAtendente.push(`${metodo} ${caminho}`)
    if (o.falhar?.(metodo, caminho)) throw new Error(`chatwoot 500 em ${metodo} ${caminho}`)
    if (caminho.startsWith('/inbox_members/')) return { payload: o.membros?.[Number(caminho.split('/')[2])] ?? [] }
    if (caminho.startsWith('/conversations?')) {
      const pagina = Number(new URLSearchParams(caminho.split('?')[1]).get('page'))
      return { data: { payload: o.atribuidasPorPagina?.[pagina - 1] ?? [] } }
    }
    if (caminho.endsWith('/assignments')) {
      if (!o.naoGrava) atendenteAtual = corpo.assignee_id
      return null
    }
    if (caminho.endsWith('/labels')) {
      if (metodo === 'POST') etiquetas = corpo.labels
      return { payload: etiquetas }
    }
    if (caminho.endsWith('/toggle_status')) { status = corpo.status; return { payload: { success: true, current_status: status } } }
    if (caminho.endsWith('/messages')) {
      corpos.push(corpo)
      return { id: 9001, content: corpo?.content ?? null, message_type: 1, created_at: 1790000000, private: !!corpo?.private, content_attributes: corpo?.content_attributes ?? {}, sender: { type: 'user', name: 'Lucca' } }
    }
    if (caminho.startsWith('/inboxes/')) return { id: o.inbox ?? 5, message_templates: o.templates ?? [] }
    return {
      id: 356, inbox_id: o.inbox ?? 5, status, can_reply: o.podeResponder ?? true,
      meta: { sender: { phone_number: '+5517999990000' }, assignee: atendenteAtual ? { id: atendenteAtual, name: 'Alguém' } : null },
    }
  }
  const deps: Deps = {
    pedir: async (metodo, caminho, corpo) => responder(metodo, caminho, corpo),
    espelharMensagem: async (l) => { mensagens.push(l) },
    espelharEstado: async (e) => { estados.push(e) },
    enviarFormulario: async (caminho, form) => { formularios.push(form); return responder('POST', caminho, { content: form.get('content') }) },
    caixas: async () => new Map(o.caixas ?? [[5, { canal: 'uazapi', ativa: true }]]),
    conversasComEtiqueta: async () => o.comEtiqueta ?? [],
    tirarDoCatalogo: async (nome) => { catalogoApagado.push(nome) },
  }
  // o token pessoal de quem manda: as mesmas respostas, mas a chamada fica marcada como dela
  const envio = {
    pedir: async (metodo: 'GET' | 'POST', caminho: string, corpo?: unknown) => responder(metodo, caminho, corpo, true),
    enviarFormulario: async (caminho: string, form: FormData) => { formularios.push(form); return responder('POST', caminho, { content: form.get('content') }, true) },
  }
  QUEM = { id: 'user-1', nome: 'Thais', remetente: { assinatura: 'Thaís', envio } }
  return { deps, chamadas, mensagens, estados, formularios, corpos, porAtendente, catalogoApagado, etiquetas: () => etiquetas, status: () => status, atendente: () => atendenteAtual }
}

const pedidoEnviar = { acao: 'enviar' as const, conversa_id: 356, texto: 'Bom dia!', voz: false }

describe('lerPedido', () => {
  it('enviar: texto limpo; sem texto e sem arquivo recusa', () => {
    expect(lerPedido({ acao: 'enviar', conversa_id: 356, texto: '  oi  ' }, false)).toEqual({ acao: 'enviar', conversa_id: 356, texto: 'oi', voz: false })
    expect(typeof lerPedido({ acao: 'enviar', conversa_id: 356, texto: '   ' }, false)).toBe('string')
  })

  it('multipart: os campos chegam como texto', () => {
    expect(lerPedido({ acao: 'enviar', conversa_id: '356', voz: '1' }, true)).toEqual({ acao: 'enviar', conversa_id: 356, texto: null, voz: true })
    expect(lerPedido({ acao: 'ia', conversa_id: '356', ligada: 'false' }, false)).toEqual({ acao: 'ia', conversa_id: 356, ligada: false })
  })

  it('conta e caixa mandadas pelo navegador são ignoradas', () => {
    const p = lerPedido({ acao: 'encerrar', conversa_id: 356, conta: 9, inbox_id: 2 }, false)
    expect(p).toEqual({ acao: 'encerrar', conversa_id: 356 })
  })

  it('recusa conversa inválida, ação desconhecida, ia sem lado e arquivo fora do enviar', () => {
    for (const corpo of [null, {}, { acao: 'enviar', conversa_id: 0, texto: 'x' }, { acao: 'apagar', conversa_id: 1 }, { acao: 'ia', conversa_id: 1 }]) {
      expect(typeof lerPedido(corpo, false)).toBe('string')
    }
    expect(typeof lerPedido({ acao: 'ia', conversa_id: 1, ligada: true }, true)).toBe('string')
  })
})

describe('recusaDoArquivo', () => {
  it('aceita o que o WhatsApp aceita, com ou sem o codec no tipo', () => {
    expect(recusaDoArquivo('image/jpeg', 1000)).toBeNull()
    expect(recusaDoArquivo('audio/ogg; codecs=opus', 1000)).toBeNull()
    expect(recusaDoArquivo('application/pdf', TETO_ENVIO)).toBeNull()
  })

  it('recusa vazio, grande demais e tipo que não vai', () => {
    expect(recusaDoArquivo('image/jpeg', 0)).toMatch(/vazio/)
    expect(recusaDoArquivo('image/jpeg', TETO_ENVIO + 1)).toMatch(/16 MB/)
    expect(recusaDoArquivo('image/webp', 1000)).toMatch(/não aceita/)
    expect(recusaDoArquivo('application/x-msdownload', 1000)).toMatch(/não aceita/)
  })
})

describe('comIA e etiquetasDaResposta', () => {
  it('pausar soma a humano sem perder as outras; ligar tira só ela', () => {
    expect(comIA(['vip'], false)).toEqual({ lista: ['vip', 'humano'], mudou: true })
    expect(comIA(['vip', 'humano'], false)).toEqual({ lista: ['vip', 'humano'], mudou: false })
    expect(comIA(['humano', 'vip'], true)).toEqual({ lista: ['vip'], mudou: true })
    expect(comIA(['vip'], true)).toEqual({ lista: ['vip'], mudou: false })
  })

  it('só aceita lista', () => {
    expect(etiquetasDaResposta({ payload: ['a', ' b ', ''] })).toEqual(['a', 'b'])
    expect(etiquetasDaResposta({ error: 'x' })).toBeNull()
    expect(etiquetasDaResposta(null)).toBeNull()
  })
})

describe('enviar', () => {
  it('pausa a IA antes de a mensagem sair, carimba quem mandou e espelha', async () => {
    const c = chatwootFalso({ etiquetas: ['vip'] })
    const r = await enviar(c.deps, QUEM, pedidoEnviar, null)
    expect(r).toMatchObject({ status: 200, corpo: { ok: true, mensagem_id: 9001, etiquetas: ['vip', 'humano'] } })
    const iLabel = c.chamadas.indexOf('POST /conversations/356/labels')
    const iMsg = c.chamadas.indexOf('POST /conversations/356/messages')
    expect(iLabel).toBeGreaterThan(-1)
    expect(iMsg).toBeGreaterThan(iLabel)
    expect(c.corpos[0]).toMatchObject({ content: 'Bom dia!', message_type: 'outgoing', private: false, content_attributes: { autor: 'equipe', autor_nome: 'Thais', origem: 'dash' } })
    // o token é o da integração ("Lucca"): quem aparece na tela é quem mandou pelo dash
    expect(c.mensagens[0]).toMatchObject({ id: 9001, conversa_id: 356, inbox_id: 5, autor: 'equipe', autor_nome: 'Thais', canal_envio: 'chatwoot', do_celular: false, status_entrega: 'sent', telefone: '+5517999990000' })
    expect(c.estados[c.estados.length - 1]).toEqual({ conversa_id: 356, status: 'open', etiquetas: ['vip', 'humano'] })
  })

  it('não conseguiu pausar a IA: nada é enviado', async () => {
    const c = chatwootFalso({ falhar: (m, p) => m === 'POST' && p.endsWith('/labels') })
    const r = await enviar(c.deps, QUEM, pedidoEnviar, null)
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, codigo: 'pausa' } })
    expect(c.chamadas.some(x => x.endsWith('/messages'))).toBe(false)
    expect(c.mensagens).toHaveLength(0)
  })

  it('conversa de outra caixa não existe para a aba', async () => {
    const c = chatwootFalso({ inbox: 2 })
    const r = await enviar(c.deps, QUEM, pedidoEnviar, null)
    expect(r).toMatchObject({ status: 404, corpo: { codigo: 'conversa' } })
    expect(c.chamadas).toEqual(['GET /conversations/356'])
  })

  it('o Chatwoot recusou a mensagem: avisa que a IA ficou pausada e não espelha', async () => {
    const c = chatwootFalso({ falhar: (m, p) => m === 'POST' && p.endsWith('/messages') })
    const r = await enviar(c.deps, QUEM, pedidoEnviar, null)
    expect(r).toMatchObject({ status: 502, corpo: { codigo: 'envio' } })
    expect(c.etiquetas()).toContain('humano')
    expect(c.mensagens).toHaveLength(0)
  })

  it('conversa encerrada reabre antes de enviar', async () => {
    const c = chatwootFalso({ status: 'resolved' })
    await enviar(c.deps, QUEM, pedidoEnviar, null)
    expect(c.status()).toBe('open')
    expect(c.chamadas.indexOf('POST /conversations/356/toggle_status')).toBeLessThan(c.chamadas.indexOf('POST /conversations/356/messages'))
  })

  it('arquivo vai em multipart, com a legenda e o carimbo', async () => {
    const c = chatwootFalso()
    const arquivo = new File([new Uint8Array(10)], 'foto.jpg', { type: 'image/jpeg' })
    const r = await enviar(c.deps, QUEM, { ...pedidoEnviar, texto: 'a medida' }, arquivo)
    expect(r.status).toBe(200)
    const f = c.formularios[0]
    expect(f.get('content')).toBe('a medida')
    expect(f.get('message_type')).toBe('outgoing')
    expect(f.get('content_attributes[autor]')).toBe('equipe')
    expect(f.get('content_attributes[autor_nome]')).toBe('Thais')
    expect((f.get('attachments[]') as File).name).toBe('foto.jpg')
  })
})

describe('ia', () => {
  it('pausar põe a humano; religar tira', async () => {
    const c = chatwootFalso({ etiquetas: ['vip'] })
    expect((await ia(c.deps, { acao: 'ia', conversa_id: 356, ligada: false })).corpo).toMatchObject({ ok: true, etiquetas: ['vip', 'humano'] })
    expect((await ia(c.deps, { acao: 'ia', conversa_id: 356, ligada: true })).corpo).toMatchObject({ ok: true, etiquetas: ['vip'] })
    expect(c.estados[c.estados.length - 1]).toEqual({ conversa_id: 356, status: 'open', etiquetas: ['vip'] })
  })

  it('o Chatwoot fora do ar vira frase, não exceção', async () => {
    const c = chatwootFalso({ falhar: (_m, p) => p.endsWith('/labels') })
    expect(await ia(c.deps, { acao: 'ia', conversa_id: 356, ligada: false })).toMatchObject({ status: 502, corpo: { codigo: 'etiquetas' } })
  })
})

describe('encerrar', () => {
  it('religa a IA, deixa a nota e resolve, nessa ordem', async () => {
    const c = chatwootFalso({ etiquetas: ['humano'] })
    const r = await encerrar(c.deps, QUEM, { acao: 'encerrar', conversa_id: 356 })
    expect(r).toMatchObject({ status: 200, corpo: { ok: true, etiquetas: [] } })
    const ordem = ['POST /conversations/356/labels', 'POST /conversations/356/messages', 'POST /conversations/356/toggle_status'].map(x => c.chamadas.indexOf(x))
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b))
    expect(ordem.every(i => i > -1)).toBe(true)
    expect(c.corpos[0]).toMatchObject({ private: true })
    expect(c.status()).toBe('resolved')
    expect(c.estados[c.estados.length - 1]).toEqual({ conversa_id: 356, status: 'resolved', etiquetas: [] })
  })

  it('já encerrada: não mexe em nada', async () => {
    const c = chatwootFalso({ status: 'resolved', etiquetas: ['humano'] })
    const r = await encerrar(c.deps, QUEM, { acao: 'encerrar', conversa_id: 356 })
    expect(r.corpo).toMatchObject({ ok: true, ja_encerrada: true })
    expect(c.chamadas).toEqual(['GET /conversations/356'])
  })

  it('o Chatwoot não resolveu: diz que a IA já foi religada', async () => {
    const c = chatwootFalso({ etiquetas: ['humano'], falhar: (_m, p) => p.endsWith('/toggle_status') })
    const r = await encerrar(c.deps, QUEM, { acao: 'encerrar', conversa_id: 356 })
    expect(r).toMatchObject({ status: 502, corpo: { codigo: 'status' } })
    expect(c.etiquetas()).toEqual([])
  })
})

// ── API Oficial (Meta): preparado, nada disso vale na caixa da Uazapi ─────────

const META: [number, Caixa][] = [[5, { canal: 'uazapi', ativa: true }], [9, { canal: 'meta', ativa: true }]]
const MODELO_OK = {
  name: 'retomar_orcamento', language: 'pt_BR', category: 'UTILITY', status: 'APPROVED',
  components: [{ type: 'BODY', text: 'Oi {{1}}, seu orçamento de {{2}} continua de pé. Quer seguir?' }],
}

describe('caixas e janela da Meta', () => {
  it('conversa de caixa fora de caixas_whatsapp não é da loja', async () => {
    const cw = chatwootFalso({ inbox: 7 })
    expect((await enviar(cw.deps, QUEM, pedidoEnviar, null)).status).toBe(404)
    expect(cw.chamadas.some(c => c.includes('/labels'))).toBe(false)
  })

  it('Uazapi ignora can_reply: o texto sai mesmo com o Chatwoot dizendo que não', async () => {
    const cw = chatwootFalso({ podeResponder: false })
    expect((await enviar(cw.deps, QUEM, pedidoEnviar, null)).status).toBe(200)
  })

  it('Meta com janela fechada: recusa o texto ANTES de pausar a IA', async () => {
    const cw = chatwootFalso({ inbox: 9, caixas: META, podeResponder: false })
    const r = await enviar(cw.deps, QUEM, pedidoEnviar, null)
    expect(r.status).toBe(409)
    expect(r.corpo.codigo).toBe('janela_fechada')
    expect(cw.etiquetas()).toEqual([])
    expect(cw.corpos).toEqual([])
  })

  it('caixa desativada (número antigo) não envia', async () => {
    const cw = chatwootFalso({ caixas: [[5, { canal: 'uazapi', ativa: false }]] })
    const r = await enviar(cw.deps, QUEM, pedidoEnviar, null)
    expect(r.corpo.codigo).toBe('so_leitura')
    expect(cw.etiquetas()).toEqual([])
  })
})

describe('modelos (só Meta)', () => {
  const pedidoModelo = { acao: 'enviar_modelo' as const, conversa_id: 356, nome: 'retomar_orcamento', idioma: 'pt_BR', parametros: ['Ana', 'persiana rolô'] }

  it('lerPedido aceita enviar_modelo e modelos', () => {
    expect(lerPedido({ acao: 'enviar_modelo', conversa_id: 356, nome: ' retomar_orcamento ', parametros: ['a'] }, false))
      .toEqual({ acao: 'enviar_modelo', conversa_id: 356, nome: 'retomar_orcamento', idioma: null, parametros: ['a'] })
    expect(lerPedido({ acao: 'modelos', conversa_id: 356 }, false)).toEqual({ acao: 'modelos', conversa_id: 356 })
    expect(typeof lerPedido({ acao: 'enviar_modelo', conversa_id: 356, nome: '' }, false)).toBe('string')
    expect(typeof lerPedido({ acao: 'enviar_modelo', conversa_id: 356, nome: 'x', parametros: [1] }, false)).toBe('string')
  })

  it('modelo na Uazapi é recusado sem tocar nas etiquetas', async () => {
    const cw = chatwootFalso()
    const r = await enviar(cw.deps, QUEM, pedidoModelo, null)
    expect(r.corpo.codigo).toBe('modelo_so_oficial')
    expect(cw.etiquetas()).toEqual([])
  })

  it('Meta com janela fechada: o modelo sai preenchido, com template_params, e pausa a IA antes', async () => {
    const cw = chatwootFalso({ inbox: 9, caixas: META, podeResponder: false, templates: [MODELO_OK] })
    const r = await enviar(cw.deps, QUEM, pedidoModelo, null)
    expect(r.status).toBe(200)
    expect(cw.corpos[0].content).toBe('Oi Ana, seu orçamento de persiana rolô continua de pé. Quer seguir?')
    expect(cw.corpos[0].template_params).toMatchObject({ name: 'retomar_orcamento', language: 'pt_BR', processed_params: { body: { 1: 'Ana', 2: 'persiana rolô' } } })
    expect(cw.corpos[0].content_attributes).toMatchObject({ autor: 'equipe', autor_nome: 'Thais', modelo: 'retomar_orcamento' })
    const pausa = cw.chamadas.indexOf('POST /conversations/356/labels')
    const envio = cw.chamadas.indexOf('POST /conversations/356/messages')
    expect(pausa).toBeGreaterThan(-1)
    expect(pausa).toBeLessThan(envio)
  })

  it('campo faltando ou modelo que não existe: nada sai e a IA não pausa', async () => {
    for (const p of [{ ...pedidoModelo, parametros: ['Ana'] }, { ...pedidoModelo, nome: 'nao_existe' }]) {
      const cw = chatwootFalso({ inbox: 9, caixas: META, templates: [MODELO_OK] })
      const r = await enviar(cw.deps, QUEM, p, null)
      expect(r.status).toBeGreaterThanOrEqual(400)
      expect(cw.etiquetas()).toEqual([])
      expect(cw.corpos).toEqual([])
    }
  })

  it('lista: vazia na Uazapi; na Meta vem com a janela', async () => {
    expect((await modelos(chatwootFalso().deps, { acao: 'modelos', conversa_id: 356 })).corpo).toEqual({ ok: true, modelos: [], janela_fechada: false })
    const r = await modelos(chatwootFalso({ inbox: 9, caixas: META, podeResponder: false, templates: [MODELO_OK] }).deps, { acao: 'modelos', conversa_id: 356 })
    expect(r.corpo.janela_fechada).toBe(true)
    expect((r.corpo.modelos as { nome: string }[]).map(m => m.nome)).toEqual(['retomar_orcamento'])
  })
})

describe('quem manda mensagem (token pessoal)', () => {
  it('a mensagem sai pelo token da atendente; etiquetas e leitura seguem no da integração', async () => {
    const cw = chatwootFalso()
    expect((await enviar(cw.deps, QUEM, pedidoEnviar, null)).status).toBe(200)
    expect(cw.porAtendente).toEqual(['POST /conversations/356/messages'])
    expect(cw.chamadas).toContain('POST /conversations/356/labels')
  })

  it('sem token de atendente: recusa antes de qualquer chamada e a IA não pausa', async () => {
    const cw = chatwootFalso()
    const r = await enviar(cw.deps, { ...QUEM, remetente: null }, pedidoEnviar, null)
    expect(r.status).toBe(403)
    expect(r.corpo.codigo).toBe('so_atendentes')
    expect(cw.chamadas).toEqual([])
  })

  it('sem token de atendente ainda pausa, religa e encerra', async () => {
    const cw = chatwootFalso()
    expect((await ia(cw.deps, { acao: 'ia', conversa_id: 356, ligada: false })).status).toBe(200)
    expect(cw.etiquetas()).toContain('humano')
  })
})

describe('o nome que o cliente vê', () => {
  it('Uazapi sem token pessoal: recusa (sairia "*Lucca*") e a IA não pausa', async () => {
    const cw = chatwootFalso()
    const r = await enviar(cw.deps, { ...QUEM, remetente: { assinatura: 'Thaís', envio: null } }, pedidoEnviar, null)
    expect(r.corpo.codigo).toBe('sem_token')
    expect(cw.etiquetas()).toEqual([])
  })

  it('Uazapi com token: o texto vai sem prefixo (a integração já assina)', async () => {
    const cw = chatwootFalso()
    await enviar(cw.deps, QUEM, pedidoEnviar, null)
    expect(cw.corpos[0].content).toBe('Bom dia!')
  })

  it('Meta: sem token pessoal, pelo token da integração, com *Thaís* na primeira linha', async () => {
    const cw = chatwootFalso({ inbox: 9, caixas: META })
    const r = await enviar(cw.deps, { ...QUEM, remetente: { assinatura: 'Thaís', envio: null } }, pedidoEnviar, null)
    expect(r.status).toBe(200)
    expect(cw.corpos[0].content).toBe('*Thaís*\nBom dia!')
    expect(cw.porAtendente).toEqual([])
  })

  it('Meta: modelo sai como aprovado, sem o nome', async () => {
    const cw = chatwootFalso({ inbox: 9, caixas: META, templates: [MODELO_OK] })
    await enviar(cw.deps, QUEM, { acao: 'enviar_modelo', conversa_id: 356, nome: 'retomar_orcamento', idioma: 'pt_BR', parametros: ['Ana', 'rolô'] }, null)
    expect(cw.corpos[0].content.startsWith('*')).toBe(false)
  })
})

describe('etiquetas da equipe', () => {
  it('lerPedido: pôr, tirar e apagar; a humano e as da Amanda são recusadas', () => {
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: true }, false)).toEqual({ acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: true })
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: 'false' }, false)).toMatchObject({ por: false })
    expect(lerPedido({ acao: 'apagar_etiqueta', nome: 'ligacao' }, false)).toEqual({ acao: 'apagar_etiqueta', nome: 'ligacao' })
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'humano', por: true }, false)).toMatch(/botão da IA/)
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'quer-fechar', por: false }, false)).toMatch(/Amanda/)
    expect(lerPedido({ acao: 'apagar_etiqueta', nome: 'lead-quente' }, false)).toMatch(/Amanda/)
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'Falta Pagar', por: true }, false)).toMatch(/inválido/)
    expect(lerPedido({ acao: 'etiquetas', conversa_id: 356, nome: 'ligacao' }, false)).toMatch(/pôr ou tirar/)
  })

  it('a lista da Amanda é a mesma na tela e na function', () => {
    expect([...DA_AMANDA].sort()).toEqual([...ETIQUETAS_DA_AMANDA].sort())
  })

  it('põe sem mexer na humano nem nas da Amanda, e espelha', async () => {
    const c = chatwootFalso({ etiquetas: ['humano', 'lead-quente'] })
    const r = await etiquetar(c.deps, { acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: true })
    expect(r.corpo).toMatchObject({ ok: true, etiquetas: ['humano', 'lead-quente', 'falta-pagar'] })
    expect(c.estados[c.estados.length - 1]).toEqual({ conversa_id: 356, status: 'open', etiquetas: ['humano', 'lead-quente', 'falta-pagar'] })
  })

  it('tira só a pedida; se já está como pedido, não grava', async () => {
    const c = chatwootFalso({ etiquetas: ['humano', 'falta-pagar', 'ligacao'] })
    expect((await etiquetar(c.deps, { acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: false })).corpo).toMatchObject({ etiquetas: ['humano', 'ligacao'] })
    const antes = c.chamadas.filter(x => x.startsWith('POST')).length
    await etiquetar(c.deps, { acao: 'etiquetas', conversa_id: 356, nome: 'falta-pagar', por: false })
    expect(c.chamadas.filter(x => x.startsWith('POST')).length).toBe(antes)
  })

  it('conversa de fora da loja e Chatwoot fora do ar viram frase', async () => {
    expect(await etiquetar(chatwootFalso({ inbox: 9 }).deps, { acao: 'etiquetas', conversa_id: 356, nome: 'ligacao', por: true })).toMatchObject({ status: 404 })
    const c = chatwootFalso({ falhar: (m, p) => m === 'POST' && p.endsWith('/labels') })
    expect(await etiquetar(c.deps, { acao: 'etiquetas', conversa_id: 356, nome: 'ligacao', por: true })).toMatchObject({ status: 502, corpo: { codigo: 'etiquetas' } })
  })

  it('apagar tira das conversas e depois do catálogo', async () => {
    const c = chatwootFalso({ etiquetas: ['ligacao', 'humano'], comEtiqueta: [356] })
    expect((await apagarEtiqueta(c.deps, { acao: 'apagar_etiqueta', nome: 'ligacao' })).corpo).toEqual({ ok: true, conversas: 1 })
    expect(c.etiquetas()).toEqual(['humano'])
    expect(c.catalogoApagado).toEqual(['ligacao'])
  })

  it('apagar com falha no Chatwoot deixa o catálogo', async () => {
    const c = chatwootFalso({ etiquetas: ['ligacao'], comEtiqueta: [356], falhar: (m, p) => m === 'POST' && p.endsWith('/labels') })
    expect(await apagarEtiqueta(c.deps, { acao: 'apagar_etiqueta', nome: 'ligacao' })).toMatchObject({ status: 502 })
    expect(c.catalogoApagado).toEqual([])
  })
})

describe('quem atende (agentes e atribuir)', () => {
  const MEMBROS = { 5: [{ id: 5, name: 'Atendente Amanda' }, { id: 3, name: 'Stella' }, { id: 23, name: 'Thaís', available_name: 'Thaís', email: 'Thais@Loja.com' }] }
  const conversaDe = (id: number, agente: number, nome: string) => ({ id, meta: { assignee: { id: agente, name: nome } } })

  it('lerPedido: atribuir pede o campo; null tira; agentes não pede conversa', () => {
    expect(lerPedido({ acao: 'atribuir', conversa_id: 356, agente_id: 23 }, false)).toEqual({ acao: 'atribuir', conversa_id: 356, agente_id: 23 })
    expect(lerPedido({ acao: 'atribuir', conversa_id: 356, agente_id: null }, false)).toEqual({ acao: 'atribuir', conversa_id: 356, agente_id: null })
    expect(typeof lerPedido({ acao: 'atribuir', conversa_id: 356 }, false)).toBe('string')
    expect(typeof lerPedido({ acao: 'atribuir', conversa_id: 356, agente_id: -1 }, false)).toBe('string')
    expect(lerPedido({ acao: 'agentes' }, false)).toEqual({ acao: 'agentes' })
  })

  it('agentes: os membros da caixa e quem atende cada aberta, lendo todas as páginas', async () => {
    esquecerAgentes()
    const cheia = Array.from({ length: 25 }, (_, i) => conversaDe(100 + i, 3, 'Stella'))
    const cw = chatwootFalso({ membros: MEMBROS, atribuidasPorPagina: [cheia, [conversaDe(400, 1, 'Lucca')]] })
    const r = await agentes(cw.deps, 0)
    expect(r.status).toBe(200)
    expect(r.corpo.atribuidas).toMatchObject({ 100: 3, 124: 3, 400: 1 })
    // o Lucca atende uma, mas não é da caixa: aparece com o nome, fora da escolha
    expect(r.corpo.agentes).toContainEqual({ id: 1, nome: 'Lucca', email: null, membro: false })
    expect(r.corpo.agentes).toContainEqual({ id: 23, nome: 'Thaís', email: 'thais@loja.com', membro: true })
    expect(cw.chamadas.filter(c => c.startsWith('GET /conversations?'))).toHaveLength(2)
  })

  it('agentes: membros em cache por 5 min; lista de atribuídas que falha vira null', async () => {
    esquecerAgentes()
    await agentes(chatwootFalso({ membros: MEMBROS }).deps, 0)
    const cw = chatwootFalso({ membros: {}, falhar: (_m, c) => c.startsWith('/conversations?') })
    const r = await agentes(cw.deps, 60_000)
    expect(r.corpo.atribuidas).toBeNull()
    expect((r.corpo.agentes as unknown[]).length).toBe(3)
    expect(cw.chamadas.some(c => c.startsWith('GET /inbox_members'))).toBe(false)
  })

  it('agentes: sem conseguir ler os membros e sem cache, recusa', async () => {
    esquecerAgentes()
    const r = await agentes(chatwootFalso({ falhar: (_m, c) => c.startsWith('/inbox_members') }).deps, 0)
    expect(r.status).toBe(502)
  })

  it('atribuir: passa para quem é da caixa e confere relendo', async () => {
    esquecerAgentes()
    const cw = chatwootFalso({ membros: MEMBROS })
    const r = await atribuir(cw.deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: 23 }, 0)
    expect(r).toEqual({ status: 200, corpo: { ok: true, agente_id: 23 } })
    expect(cw.atendente()).toBe(23)
    expect(cw.chamadas).toContain('POST /conversations/356/assignments')
  })

  it('atribuir: null tira o atendente; quem já atende não chama o Chatwoot', async () => {
    esquecerAgentes()
    const cw = chatwootFalso({ membros: MEMBROS, atendente: 3 })
    expect((await atribuir(cw.deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: null }, 0)).status).toBe(200)
    expect(cw.atendente()).toBeNull()
    const deNovo = chatwootFalso({ membros: MEMBROS, atendente: 3 })
    const r = await atribuir(deNovo.deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: 3 }, 0)
    expect(r.corpo).toMatchObject({ ok: true, ja_estava: true })
    expect(deNovo.chamadas.some(c => c.endsWith('/assignments'))).toBe(false)
  })

  it('atribuir: recusa quem não é da caixa, conversa de fora e gravação que não pegou', async () => {
    esquecerAgentes()
    const fora = chatwootFalso({ membros: MEMBROS })
    expect((await atribuir(fora.deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: 99 }, 0)).status).toBe(400)
    expect(fora.chamadas.some(c => c.endsWith('/assignments'))).toBe(false)
    expect((await atribuir(chatwootFalso({ membros: MEMBROS, inbox: 2 }).deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: 3 }, 0)).status).toBe(404)
    const r = await atribuir(chatwootFalso({ membros: MEMBROS, naoGrava: true }).deps, QUEM, { acao: 'atribuir', conversa_id: 356, agente_id: 3 }, 0)
    expect(r.status).toBe(502)
  })
})
