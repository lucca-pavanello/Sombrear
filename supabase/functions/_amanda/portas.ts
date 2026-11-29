// As portas de verdade da Amanda em código: fetch puro (roda no Deno da edge function e no Node do teste).
// Cada uma espelha o nó do n8n que substitui: mesma tabela, mesmo filtro, mesmo corpo.
import { muse } from '../_motor/modelo.ts'
import { TEXTOS } from './vivo/textos.ts'
import type { Json } from './rodar.ts'
import type { Arquivo, Config, ModoAmanda, Portas } from './tipos.ts'

export type EnvAmanda = {
  SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string
  /** a chave que o Chatwoot manda na URL do webhook (?chave=) e a entrada manda pra resposta */
  AMANDA_CHAVE: string
  CHATWOOT_URL: string; CHATWOOT_TOKEN: string
  /** caixas atendidas e as da Meta, separadas por vírgula */
  AMANDA_CAIXAS: string; AMANDA_CAIXAS_META?: string
  AMANDA_USUARIO_IA?: string
  /** a chave do Muse (a do nó "2.5Flash1"); a do OpenAI só transcreve áudio */
  META_API_KEY_AGENTE: string; OPENAI_API_KEY?: string
  /** canal dos avisos internos: outra instância Uazapi, NUNCA a da loja (que morre na coexistência) */
  AVISOS_UAZAPI_URL?: string; AVISOS_UAZAPI_TOKEN?: string; AVISOS_GRUPO?: string; AVISOS_ALERTA?: string
  /** leitura do item do catálogo (só enquanto a loja estiver na Uazapi) */
  CATALOGO_UAZAPI_URL?: string; CATALOGO_UAZAPI_TOKEN?: string; CATALOGO_JID?: string
}

export function config(env: EnvAmanda): Config {
  const lista = (s?: string) => String(s ?? '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0)
  return {
    // a caixa 5 (Uazapi da loja, do n8n) sai da lista aqui e de novo no amanda.ts (caixaAtendida)
    caixas: lista(env.AMANDA_CAIXAS).filter((n) => n !== 5), caixasMeta: lista(env.AMANDA_CAIXAS_META).filter((n) => n !== 5), autor: 'stella_ia',
    usuarioIa: Number(env.AMANDA_USUARIO_IA ?? 5), assinatura: '*Amanda*', pausaNoCelular: true,
    esperas: { juncao: Number(TEXTOS.esperas.juncao), entreBolhas: Number(TEXTOS.esperas.entre_bolhas), antiCorrida: Number(TEXTOS.esperas.anti_corrida) },
    chatwootPainel: env.CHATWOOT_URL.replace(/\/+$/, ''),
  }
}

const enc = encodeURIComponent

export function criarPortas(env: EnvAmanda, f: typeof fetch = fetch): Portas {
  const base = env.SUPABASE_URL.replace(/\/+$/, '')
  const cw = env.CHATWOOT_URL.replace(/\/+$/, '')
  const cab = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
  async function rest<T>(caminho: string, init: RequestInit = {}): Promise<T> {
    const r = await f(`${base}/rest/v1/${caminho}`, { ...init, headers: { ...cab, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
    if (!r.ok) throw new Error(`Supabase ${r.status} em ${caminho.split('?')[0]}`)
    const t = await r.text()
    return (t ? JSON.parse(t) : null) as T
  }
  const cwFetch = (url: string, init: RequestInit = {}) => f(url, { ...init, headers: { api_access_token: env.CHATWOOT_TOKEN, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
  async function baixar(url: string): Promise<Arquivo | null> {
    try {
      const r = await f(url, { signal: AbortSignal.timeout(30_000) })
      if (!r.ok) return null
      const nome = decodeURIComponent((url.split('?')[0].split('/').pop() || 'arquivo')).slice(0, 80)
      return { bytes: new Uint8Array(await r.arrayBuffer()), mime: r.headers.get('content-type')?.split(';')[0] || 'application/octet-stream', nome }
    } catch { return null }
  }
  async function uazapi(url: string | undefined, token: string | undefined, numero: string | undefined, texto: string, origem: string): Promise<boolean> {
    if (!url || !token || !numero) return false
    const number = numero.includes('@g.us') ? numero : numero.replace(/\D/g, '')
    const r = await f(`${url.replace(/\/+$/, '')}/send/text`, {
      method: 'POST', headers: { token, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ number, text: texto, linkPreview: false, track_source: `amanda-codigo:${origem}` }),
    }).catch(() => null)
    return !!r?.ok
  }

  const p: Portas = {
    agora: () => new Date(),
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
    novoId: () => crypto.randomUUID(),
    chatwoot: {
      async mensagens(conta, conversa) {
        const r = await cwFetch(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}/messages`, { signal: AbortSignal.timeout(8000) }).catch(() => null)
        if (!r?.ok) return null
        const j = await r.json()
        return Array.isArray(j?.payload) ? j.payload : null
      },
      async conversa(conta, conversa) {
        const r = await cwFetch(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}`, { signal: AbortSignal.timeout(8000) }).catch(() => null)
        return r?.ok ? await r.json() : null
      },
      async enviarTexto(conta, conversa, texto, atributos) {
        const r = await cwFetch(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}/messages`, {
          method: 'POST', body: JSON.stringify({ content: texto, message_type: 'outgoing', content_attributes: atributos }),
        })
        if (!r.ok) throw new Error(`Chatwoot ${r.status} ao enviar`)
      },
      async enviarArquivo(conta, conversa, a) {
        const fd = new FormData()
        fd.append('message_type', 'outgoing')
        fd.append('attachments[]', new Blob([a.bytes], { type: a.mime }), a.nome)
        const r = await f(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}/messages`, { method: 'POST', headers: { api_access_token: env.CHATWOOT_TOKEN }, body: fd })
        if (!r.ok) throw new Error(`Chatwoot ${r.status} ao enviar arquivo`)
      },
      async etiquetar(conta, conversa, etiquetas) {
        const r = await cwFetch(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}/labels`, { method: 'POST', body: JSON.stringify({ labels: etiquetas }), signal: AbortSignal.timeout(15_000) }).catch(() => null)
        return !!r?.ok
      },
      async lerEtiquetas(url) {
        const r = await cwFetch(url, { signal: AbortSignal.timeout(15_000) }).catch(() => null)
        return r?.ok ? await r.json() : null
      },
      async gravarEtiquetas(url, etiquetas) {
        const r = await cwFetch(url, { method: 'POST', body: JSON.stringify({ labels: etiquetas }), signal: AbortSignal.timeout(15_000) }).catch(() => null)
        return !!r?.ok
      },
      async atualizarContato(url, corpo) {
        const r = await cwFetch(url, { method: 'PUT', body: JSON.stringify(corpo), signal: AbortSignal.timeout(15_000) }).catch(() => null)
        return !!r?.ok
      },
      async nota(conta, conversa, texto) {
        await cwFetch(`${cw}/api/v1/accounts/${conta}/conversations/${conversa}/messages`, { method: 'POST', body: JSON.stringify({ content: texto, message_type: 'outgoing', private: true }) })
      },
      baixar,
    },
    banco: {
      async modo() {
        const r = await rest<{ modo: ModoAmanda }[]>('amanda_controle?select=modo&id=eq.1').catch(() => null)
        // leitura que falha = desligado (nunca responder sem saber o modo)
        return r?.[0]?.modo ?? 'desligado'
      },
      async iaResponde() {
        // erro de leitura = IA desligada: no n8n o "Postgres | modo da IA" que falha derruba a execução (ninguém responde)
        const r = await rest<{ valor: string }[]>('config_automacoes?select=valor&chave=eq.ia_responde').catch(() => null)
        if (!Array.isArray(r)) return '0'
        // paridade com `select coalesce(max(valor), '1')`: sem linha = ligada; com várias, o maior (sort().pop() = max)
        const v = r.map((x) => x.valor).filter((x) => x != null).map(String).sort().pop()
        return v ?? '1'
      },
      async lead(whatsapp) {
        const r = await rest<Json[]>(`crm_sombrear_ia?select=*&whatsapp=eq.${enc(whatsapp)}&limit=1`)
        return r?.[0] ?? null
      },
      async criarLead(campos) { await rest('crm_sombrear_ia', { method: 'POST', body: JSON.stringify(campos), headers: { Prefer: 'return=minimal' } }) },
      async reativarHistorico(whatsapp) {
        await rest(`crm_sombrear_ia?whatsapp=eq.${enc(whatsapp)}&status_lead=eq.historico`, { method: 'PATCH', body: JSON.stringify({ status_lead: '1' }), headers: { Prefer: 'return=minimal' } })
      },
      async crmSegueVivo(v) {
        await rest('rpc/amanda_crm_segue_vivo', { method: 'POST', body: JSON.stringify({ p_identificador: v.identificador, p_whatsapp: v.whatsapp, p_nome: v.nome, p_labels: v.labels, p_conta: v.conta, p_conversa: v.conversa }) })
      },
      async atualizarLead(filtro, campos) { await rest(`crm_sombrear_ia?${filtro}`, { method: 'PATCH', body: JSON.stringify(campos), headers: { Prefer: 'return=minimal' } }) },
      async tabela(nome) {
        // getAll do n8n: tudo, em páginas de 1000 (teto do PostgREST)
        const out: Json[] = []
        const sep = nome.includes('?') ? '&' : '?'
        for (let de = 0; de < 50_000; de += 1000) {
          const r = await rest<Json[]>(`${nome}${sep}select=*`, { headers: { Range: `${de}-${de + 999}`, 'Range-Unit': 'items' } })
          out.push(...(r ?? []))
          if (!r || r.length < 1000) break
        }
        return out
      },
      async inserir(tabela, linha) {
        const r = await rest<Json[]>(tabela, { method: 'POST', body: JSON.stringify(linha), headers: { Prefer: 'return=representation' } })
        return r?.[0] ?? null
      },
      memoria: {
        ler: async (sessao) => (await rest<{ message: Json }[]>(`n8n_chat_histories?select=message&session_id=eq.${enc(sessao)}&order=id.asc`)) as never ?? [],
        gravar: async (sessao, linhas) => { await rest('n8n_chat_histories', { method: 'POST', body: JSON.stringify(linhas.map((message) => ({ session_id: sessao, message }))), headers: { Prefer: 'return=minimal' } }) },
      },
      entrada: {
        async empilhar(m) {
          const r = await f(`${base}/rest/v1/amanda_entrada?select=id&on_conflict=mensagem_id`, {
            method: 'POST', headers: { ...cab, 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=ignore-duplicates' },
            body: JSON.stringify({ mensagem_id: m.mensagemId, conversa: m.conversa, telefone: m.telefone, conteudo: m.conteudo }),
          })
          if (!r.ok) throw new Error(`Supabase ${r.status} ao empilhar`)
          const j = await r.json()
          return j?.[0]?.id ?? null
        },
        async ultimaPendente(telefone) {
          const r = await rest<{ id: number }[]>(`amanda_entrada?select=id&telefone=eq.${enc(telefone)}&consumida_por=is.null&order=id.desc&limit=1`)
          return r?.[0]?.id ?? null
        },
        async temPendente(telefone) {
          const r = await rest<{ id: number }[]>(`amanda_entrada?select=id&telefone=eq.${enc(telefone)}&consumida_por=is.null&limit=1`)
          return !!r?.length
        },
        async consumir(telefone, ateId, execucao) {
          const r = await rest<{ conteudo: string }[]>('rpc/amanda_consumir', { method: 'POST', body: JSON.stringify({ p_telefone: telefone, p_ate: ateId, p_execucao: execucao }) })
          return (r ?? []).map((x) => String(x.conteudo ?? ''))
        },
      },
      trava: {
        pegar: async (telefone, dono, segundos) => !!(await rest<boolean>('rpc/amanda_pegar_trava', { method: 'POST', body: JSON.stringify({ p_telefone: telefone, p_dono: dono, p_segundos: segundos }) })),
        soltar: async (telefone, dono) => { await rest(`amanda_trava?telefone=eq.${enc(telefone)}&dono=eq.${enc(dono)}`, { method: 'DELETE' }) },
      },
      estado: {
        async ler(chave) {
          const r = await rest<{ valor: unknown; atualizado_em: string }[]>(`amanda_estado?select=valor,atualizado_em&chave=eq.${enc(chave)}`)
          return r?.[0] ? { valor: r[0].valor, em: r[0].atualizado_em } : null
        },
        async gravar(chave, valor) {
          await rest('amanda_estado?on_conflict=chave', { method: 'POST', body: JSON.stringify({ chave, valor, atualizado_em: new Date().toISOString() }), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } })
        },
        async apagar(chave) { await rest(`amanda_estado?chave=eq.${enc(chave)}`, { method: 'DELETE' }) },
      },
      execucao: {
        async abrir(e) { await rest('amanda_execucoes', { method: 'POST', body: JSON.stringify(e), headers: { Prefer: 'return=minimal' } }) },
        async fechar(id, x) { await rest(`amanda_execucoes?id=eq.${enc(id)}`, { method: 'PATCH', body: JSON.stringify({ ...x, fim: new Date().toISOString() }), headers: { Prefer: 'return=minimal' } }) },
      },
      async aviso(a) { await rest('amanda_avisos', { method: 'POST', body: JSON.stringify(a), headers: { Prefer: 'return=minimal' } }).catch(() => {}) },
    },
    modelo: muse({ chave: env.META_API_KEY_AGENTE, modelo: TEXTOS.modelo.model.value, raciocinio: TEXTOS.modelo.options.reasoningEffort as 'minimal', tentativas: TEXTOS.modelo.options.maxRetries, fetch: f }),
    async completar(corpo) {
      const r = await f('https://api.meta.ai/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(90_000),
        headers: { Authorization: `Bearer ${env.META_API_KEY_AGENTE}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
      }).catch(() => null)
      return r?.ok ? await r.json() : null
    },
    async transcrever(a) {
      if (!env.OPENAI_API_KEY) return ''
      const fd = new FormData()
      fd.append('model', 'whisper-1')
      fd.append('file', new Blob([a.bytes], { type: a.mime || 'audio/ogg' }), a.nome || 'audio.ogg')
      const r = await f('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: fd, signal: AbortSignal.timeout(90_000) }).catch(() => null)
      return r?.ok ? String((await r.json())?.text ?? '') : ''
    },
    avisos: {
      async grupo(texto, origem) {
        const ok = await uazapi(env.AVISOS_UAZAPI_URL, env.AVISOS_UAZAPI_TOKEN, env.AVISOS_GRUPO, texto, origem)
        await p.banco.aviso({ tipo: 'grupo', texto, enviado: ok, canal: ok ? 'uazapi-avisos' : 'so-registro' })
        return ok
      },
      async alerta(texto) {
        const ok = await uazapi(env.AVISOS_UAZAPI_URL, env.AVISOS_UAZAPI_TOKEN, env.AVISOS_ALERTA, texto, 'alerta')
        await p.banco.aviso({ tipo: 'alerta', texto, enviado: ok, canal: ok ? 'uazapi-avisos' : 'so-registro' })
        return ok
      },
    },
    async catalogo(id) {
      if (!env.CATALOGO_UAZAPI_URL || !env.CATALOGO_UAZAPI_TOKEN || !env.CATALOGO_JID) return null
      const r = await f(`${env.CATALOGO_UAZAPI_URL.replace(/\/+$/, '')}/business/catalog/info`, {
        method: 'POST', headers: { token: env.CATALOGO_UAZAPI_TOKEN, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(7000),
        body: JSON.stringify({ jid: env.CATALOGO_JID, id }),
      }).catch(() => null)
      if (!r?.ok) return null
      const j = await r.json().catch(() => null)
      return j?.response?.name ?? j?.name ?? null
    },
    midiaFixa: (nome) => baixar(`${base}/storage/v1/object/public/stella-midia/${enc(nome)}`),
  }
  return p
}
