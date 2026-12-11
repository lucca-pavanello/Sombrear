// A function amanda-teste (sub-aba "Testar IA" do Agente IA), em fetch puro, no molde da <slug>-teste do motor do
// MIP (plataforma/motor/borda/teste.ts): a equipe conversa com a Amanda, marca cada resposta com "bom" ou
// "corrigir", e o que marca como "corrigir" passa a valer NA HORA nas próximas respostas DO TESTE.
//
// Diferença de propósito em relação ao MIP: lá a correção em uso também entra no agente do WhatsApp (desde
// 28/11/2026). Aqui NÃO: a Amanda do WhatsApp é o workflow do n8n, e esta function não tem como (nem deve) mexer
// nele. A correção fica em amanda_teste_feedback como proposta pendente, até alguém levar para o prompt de
// verdade e marcar `incorporada_em` (acao "incorporar", só admin).
//
// Nada sai pro mundo: sem Chatwoot, sem Uazapi, sem CRM, sem grupo (teste.ts, portasDeTeste). As únicas escritas
// desta function são em amanda_teste_feedback.
//
// POST JSON com o JWT de quem está logado no dash (aprovado e com pode_agente_ia, ou admin):
//   { acao: "responder", sessao_id, historico: [{ autor, texto, fixa? }], mensagem, estado? }
//       → { ok, bolhas, saida, fixa, acoes, imagens, estado, com_equipe, correcoes: n }
//   { acao: "feedback", sessao_id, nota: "bom"|"corrigir", comentario, conversa, resposta } → { ok }
//   { acao: "correcoes" } → { ok, correcoes: [{ id, comentario, resposta, autor, criado_em }], versao, modelo, chave_do_agente, admin }
//   { acao: "tirar_correcao", id } → { ok }
//   { acao: "incorporar", id } → { ok }   (admin: a correção já está no prompt de verdade)
// Erro: { ok: false, erro, codigo }. Conteúdo de conversa nunca vai pro log.
import { muse, ErroModelo, type Modelo } from '../_motor/modelo.ts'
import { TEXTOS } from './vivo/textos.ts'
import { ORIGEM } from './vivo/origem.ts'
import type { Json } from './rodar.ts'
import type { Portas } from './tipos.ts'
import { rodadaDeTeste, ultimaDoCliente, MAX_CORRECOES, MAX_TURNOS_TESTE, TABELA_DE_LEITURA, type CorrecaoTeste, type EstadoTeste, type TurnoTeste } from './teste.ts'

export type EnvTeste = {
  SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string
  /** a chave do Muse da Amanda (a do nó "2.5Flash1"); sem ela, a do dash (mesmo provedor e mesmo modelo) */
  META_API_KEY_AGENTE?: string; META_API_KEY?: string
}
export type OpcoesTeste = { adminEmail: string; modelo?: (chave: string) => Modelo; completar?: Portas['completar'] }

const TABELA = 'amanda_teste_feedback'
const cors: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function turnos(v: unknown): TurnoTeste[] | null {
  if (!Array.isArray(v) || v.length > MAX_TURNOS_TESTE * 4) return null
  const out: TurnoTeste[] = []
  for (const t of v) {
    const autor = (t as { autor?: unknown })?.autor
    if (autor !== 'cliente' && autor !== 'agente') return null
    out.push({ autor, texto: texto((t as { texto?: unknown }).texto, 6000), ...((t as { fixa?: unknown }).fixa === true ? { fixa: true } : {}) })
  }
  return out
}
/** o estado que a tela devolve: etiquetas curtas e a memória do nó de handoff, com teto de tamanho */
export function estadoDoPedido(v: unknown): EstadoTeste {
  const e = (v && typeof v === 'object' ? v : {}) as { etiquetas?: unknown; memoria?: unknown }
  const etiquetas = Array.isArray(e.etiquetas) ? e.etiquetas.filter((x): x is string => typeof x === 'string' && x.length <= 60).slice(0, 30) : []
  const m = e.memoria && typeof e.memoria === 'object' && !Array.isArray(e.memoria) && JSON.stringify(e.memoria).length <= 8000 ? e.memoria as Record<string, unknown> : {}
  return { etiquetas, memoria: m }
}

export async function tratarTeste(req: Request, env: EnvTeste, o: OpcoesTeste, f: typeof fetch = fetch): Promise<Response> {
  const base = env.SUPABASE_URL.replace(/\/+$/, '')
  const servico = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
  const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'content-type': 'application/json' } })
  const falha = (status: number, erro: string, codigo: string) => responder({ ok: false, erro, codigo }, status)

  async function rest<T = unknown>(caminho: string, init: RequestInit = {}): Promise<T> {
    const r = await f(`${base}/rest/v1/${caminho}`, { ...init, headers: { ...servico, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
    if (!r.ok) throw new Error(`banco ${init.method ?? 'GET'} ${caminho.split('?')[0]} respondeu ${r.status}`)
    const t = await r.text()
    return (t ? JSON.parse(t) : null) as T
  }
  const ativas = (campos: string, limite: number) =>
    rest<Record<string, unknown>[]>(`${TABELA}?select=${campos}&nota=eq.corrigir&retirada_em=is.null&incorporada_em=is.null&order=criado_em.desc&limit=${limite}`)
  /** leitura das tabelas de preço: só GET, e só as que o teste pode ler (a mesma régua de portasDeTeste) */
  async function lerTabela(nome: string): Promise<Json[]> {
    if (!TABELA_DE_LEITURA.test(nome)) throw new Error('tabela fora da leitura do teste')
    const out: Json[] = []
    const sep = nome.includes('?') ? '&' : '?'
    for (let de = 0; de < 50_000; de += 1000) {
      const r = await rest<Json[]>(`${nome}${sep}select=*`, { headers: { Range: `${de}-${de + 999}`, 'Range-Unit': 'items' } })
      out.push(...(r ?? []))
      if (!r || r.length < 1000) break
    }
    return out
  }

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return falha(405, 'Método não aceito.', 'pedido_invalido')
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
    let userId = ''
    if (token.length >= 20) {
      const r = await f(`${base}/auth/v1/user`, { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` } })
      if (r.ok) userId = String(((await r.json()) as { id?: string }).id ?? '')
    }
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return falha(401, 'Sessão expirada. Entre de novo.', 'nao_autorizado')
    // a mesma régua da aba Agente IA no Dashboard: aprovado e (admin ou pode_agente_ia)
    const [perfil] = await rest<{ approved: boolean; is_admin: boolean; pode_agente_ia: boolean; email: string; full_name: string | null }[]>(
      `profiles?select=approved,is_admin,pode_agente_ia,email,full_name&id=eq.${userId}&limit=1`)
    const admin = perfil?.is_admin === true || (!!perfil?.email && perfil.email === o.adminEmail)
    if (perfil?.approved !== true || !(admin || perfil.pode_agente_ia === true)) return falha(403, 'O teste é só pra quem tem acesso ao Agente IA.', 'sem_permissao')

    const p = await req.json().catch(() => null) as Record<string, unknown> | null
    if (!p) return falha(400, 'Pedido inválido.', 'pedido_invalido')
    const chaveAgente = !!env.META_API_KEY_AGENTE

    if (p.acao === 'correcoes') {
      return responder({
        ok: true, correcoes: await ativas('id,comentario,resposta,autor,criado_em', 100),
        versao: ORIGEM.agente, modelo: TEXTOS.modelo.model.value, chave_do_agente: chaveAgente, admin,
      })
    }
    if (p.acao === 'tirar_correcao' || p.acao === 'incorporar') {
      const id = Number(p.id)
      if (!Number.isInteger(id) || id <= 0) return falha(400, 'Pedido inválido: correção.', 'pedido_invalido')
      if (p.acao === 'incorporar' && !admin) return falha(403, 'Só o administrador marca uma correção como aplicada.', 'sem_permissao')
      const agora = new Date().toISOString()
      const campos = p.acao === 'incorporar' ? { incorporada_em: agora, incorporada_por: perfil.email } : { retirada_em: agora }
      await rest(`${TABELA}?id=eq.${id}&nota=eq.corrigir`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(campos) })
      return responder({ ok: true })
    }

    const sessaoId = texto(p.sessao_id, 64)
    if (!sessaoId) return falha(400, 'Pedido inválido.', 'pedido_invalido')

    if (p.acao === 'feedback') {
      const nota = p.nota === 'bom' || p.nota === 'corrigir' ? p.nota : null
      const conversa = turnos(p.conversa)
      const resposta = texto(p.resposta, 4000)
      const comentario = texto(p.comentario, 2000)
      if (!nota || !conversa || !resposta || (nota === 'corrigir' && !comentario)) return falha(400, 'Pedido inválido: feedback.', 'pedido_invalido')
      await rest(TABELA, {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: userId, autor: (perfil.full_name || perfil.email || '').slice(0, 120), sessao_id: sessaoId, nota, comentario, conversa, resposta, versao: ORIGEM.agente }),
      })
      return responder({ ok: true })
    }

    if (p.acao !== 'responder') return falha(400, 'Pedido inválido: ação.', 'pedido_invalido')
    const historico = turnos(p.historico)
    const mensagem = texto(p.mensagem, 4000)
    if (!historico || !mensagem) return falha(400, 'Pedido inválido: mensagem.', 'pedido_invalido')
    if (historico.filter((t) => t.autor === 'cliente').length >= MAX_TURNOS_TESTE) {
      return falha(429, 'Esta conversa chegou no limite. Reinicie pra começar outra.', 'limite_turnos')
    }
    const chave = env.META_API_KEY_AGENTE || env.META_API_KEY
    if (!chave) return falha(502, 'O modelo não está configurado.', 'modelo_falhou')
    const linhas = await ativas('id,comentario,resposta,conversa', MAX_CORRECOES)
    const correcoes: CorrecaoTeste[] = linhas.map((l) => ({ id: Number(l.id), comentario: String(l.comentario ?? ''), resposta: String(l.resposta ?? ''), cliente: ultimaDoCliente(l.conversa) }))
    // o mesmo modelo e as mesmas opções do nó da Secretaria (TEXTOS.modelo, lido da foto do n8n)
    const modelo = o.modelo ? o.modelo(chave) : muse({ chave, modelo: TEXTOS.modelo.model.value, raciocinio: TEXTOS.modelo.options.reasoningEffort as 'minimal', tentativas: TEXTOS.modelo.options.maxRetries, fetch: f })
    const completar: Portas['completar'] = o.completar ?? (async (corpo) => {
      const r = await f('https://api.meta.ai/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(90_000),
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
      }).catch(() => null)
      return r?.ok ? await r.json() : null
    })
    const r = await rodadaDeTeste({ historico, mensagem, estado: estadoDoPedido(p.estado), correcoes, agora: new Date(), modelo, completar, lerTabela })
    return responder({ ok: true, bolhas: r.bolhas, saida: r.saida, fixa: r.fixa, acoes: r.acoes, imagens: r.imagens, estado: r.estado, com_equipe: r.com_equipe, correcoes: correcoes.length })
  } catch (e) {
    // só tipo e status: o corpo de erro do modelo pode ecoar a conversa
    if (e instanceof ErroModelo) {
      console.error(`[amanda-teste] modelo ${e.status}`)
      // `detalhe` = só "Muse <status> <tipo>" (modelo.ts, erroDe): serve pra quem mantém, não tem conversa
      return responder({ ok: false, erro: 'A IA não respondeu. Tente de novo.', codigo: 'modelo_falhou', detalhe: e.message.slice(0, 80) }, 502)
    }
    console.error(`[amanda-teste] ${(e as Error).name}: ${(e as Error).message.slice(0, 160)}`)
    return falha(500, 'Erro interno no teste.', 'erro_interno')
  }
}
