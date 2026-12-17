// CÓPIA de be-authority-ecossistema/plataforma/motor (scripts/amanda/copiar-motor.mjs). NÃO EDITAR AQUI: muda lá e roda de novo.
// Etapa 11 do motor: um adaptador só pro modelo, com dois provedores. O do Garimpo é o
// Muse (o nó "🧠 Muse Spark 1.3 | Pepita" do n8n; desde 16/12/2026 muse-ember-1.1, porque a Meta tirou o
// -contributor da API; reasoningEffort minimal, maxRetries 3, sem temperatura). Fetch puro: roda no Deno (edge function) e no
// Node (teste e avaliador). Qual modelo cada cliente usa fica na versão, não no código.

/** `assinatura`: o thoughtSignature do Gemini 3, que tem que voltar junto da chamada na volta seguinte (sem ele: 400) */
export type ChamadaFerramenta = { id: string; nome: string; args: string; assinatura?: string }
export type MsgModelo =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ChamadaFerramenta[] }
  | { role: 'tool'; tool_call_id: string; nome: string; content: string }
export type DefFerramenta = { name: string; description: string; parameters: Record<string, unknown> }
/** `raciocinio` e `cache` só pra conta de custo (medir-custo.mjs); `entrada` já inclui o cache, e a `saida` do Muse já inclui o raciocínio (a do Gemini não) */
export type Uso = { entrada: number; saida: number; raciocinio?: number; cache?: number }
export type Rodada = { texto: string; chamadas: ChamadaFerramenta[]; uso: Uso }

export interface Modelo {
  /** "muse:muse-ember-1.1", vai pra motor_execucoes.modelo */
  nome: string
  rodada(o: { sistema: string; mensagens: MsgModelo[]; ferramentas: DefFerramenta[]; semFerramentas?: boolean }): Promise<Rodada>
}

export class ErroModelo extends Error {
  status: number
  constructor(msg: string, status = 0) { super(msg); this.status = status }
}

type Fetch = typeof fetch
const espera = (ms: number) => new Promise(r => setTimeout(r, ms))

/** tenta de novo em rede, 429 e 5xx, como o maxRetries do nó (backoff curto) */
async function comTentativas<T>(tentativas: number, f: () => Promise<T>): Promise<T> {
  let ultimo: unknown
  for (let t = 0; t <= tentativas; t++) {
    try { return await f() } catch (e) {
      ultimo = e
      const st = e instanceof ErroModelo ? e.status : 0
      if (e instanceof ErroModelo && st !== 0 && st !== 429 && st < 500) throw e
      if (t < tentativas) await espera(1000 * 2 ** t)
    }
  }
  throw ultimo
}

/** só status e tipo no erro: o corpo pode ecoar conversa de cliente */
async function erroDe(r: Response, quem: string): Promise<ErroModelo> {
  const corpo = (await r.text().catch(() => '')).slice(0, 400)
  let tipo = ''
  try { const j = JSON.parse(corpo); tipo = j?.error?.type ?? j?.error?.code ?? j?.error?.status ?? '' } catch { /* não era JSON */ }
  return new ErroModelo(`${quem} ${r.status}${tipo ? ` ${tipo}` : ''}`, r.status)
}

/** Muse (Meta), API compatível com OpenAI */
export type Raciocinio = 'minimal' | 'low' | 'medium'
/** `raciocinio`: fixo ou lido a cada chamada (o motor no ar lê o da versão ativa, borda/portas.ts) */
export function muse(o: { chave: string; modelo?: string; raciocinio?: Raciocinio | (() => Raciocinio | undefined); tentativas?: number; timeoutMs?: number; fetch?: Fetch; url?: string; rotulo?: string }): Modelo {
  const modelo = o.modelo ?? 'muse-ember-1.1'
  const f = o.fetch ?? fetch
  return {
    nome: `muse:${modelo}`,
    rodada: ({ sistema, mensagens, ferramentas, semFerramentas }) => comTentativas(o.tentativas ?? 3, async () => {
      const messages = [{ role: 'system', content: sistema }, ...mensagens.map(m =>
        m.role === 'assistant' ? { role: 'assistant', content: m.content, ...(m.tool_calls?.length ? { tool_calls: m.tool_calls.map(c => ({ id: c.id, type: 'function', function: { name: c.nome, arguments: c.args } })) } : {}) }
          : m.role === 'tool' ? { role: 'tool', tool_call_id: m.tool_call_id, content: m.content }
            : m)]
      const r = await f(o.url ?? 'https://api.meta.ai/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(o.timeoutMs ?? 120_000),
        headers: { Authorization: `Bearer ${o.chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelo, reasoning_effort: (typeof o.raciocinio === 'function' ? o.raciocinio() : o.raciocinio) ?? 'minimal', messages,
          ...(ferramentas.length ? { tools: ferramentas.map(t => ({ type: 'function', function: t })), tool_choice: semFerramentas ? 'none' : 'auto' } : {}),
        }),
      }).catch(e => { throw new ErroModelo(`${o.rotulo ?? 'Muse'} sem resposta (${(e as Error).name})`) })
      if (!r.ok) throw await erroDe(r, o.rotulo ?? 'Muse')
      const j = await r.json()
      const m = j?.choices?.[0]?.message ?? {}
      return {
        texto: typeof m.content === 'string' ? m.content : '',
        chamadas: (m.tool_calls ?? []).map((c: any, i: number) => ({ id: String(c.id ?? `chamada_${i}`), nome: String(c.function?.name ?? ''), args: String(c.function?.arguments ?? '{}') })).filter((c: ChamadaFerramenta) => c.nome),
        uso: {
          entrada: j?.usage?.prompt_tokens ?? 0, saida: j?.usage?.completion_tokens ?? 0,
          raciocinio: j?.usage?.completion_tokens_details?.reasoning_tokens ?? 0, cache: j?.usage?.prompt_tokens_details?.cached_tokens ?? 0,
        },
      }
    }),
  }
}

/** Gemini (generateContent com functionDeclarations) */
export function gemini(o: { chave: string; modelo?: string; tentativas?: number; timeoutMs?: number; fetch?: Fetch }): Modelo {
  const modelo = o.modelo ?? 'gemini-3.7-flash'
  const f = o.fetch ?? fetch
  return {
    nome: `gemini:${modelo}`,
    rodada: ({ sistema, mensagens, ferramentas, semFerramentas }) => comTentativas(o.tentativas ?? 3, async () => {
      const contents: any[] = []
      for (const m of mensagens) {
        if (m.role === 'user') contents.push({ role: 'user', parts: [{ text: m.content }] })
        else if (m.role === 'assistant') contents.push({ role: 'model', parts: [
          ...(m.content ? [{ text: m.content }] : []),
          ...(m.tool_calls ?? []).map(c => ({ functionCall: { name: c.nome, args: JSON.parse(c.args || '{}') }, ...(c.assinatura ? { thoughtSignature: c.assinatura } : {}) })),
        ] })
        else {
          let resposta: unknown
          try { resposta = JSON.parse(m.content) } catch { resposta = { resultado: m.content } }
          const parte = { functionResponse: { name: m.nome, response: resposta && typeof resposta === 'object' && !Array.isArray(resposta) ? resposta : { resultado: resposta } } }
          // respostas de ferramenta seguidas vão no mesmo turno, com role user (o Gemini 3.7 recusa 'function')
          const ult = contents[contents.length - 1]
          if (ult?.role === 'user' && ult.parts[0]?.functionResponse) ult.parts.push(parte); else contents.push({ role: 'user', parts: [parte] })
        }
      }
      const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${o.chave}`, {
        method: 'POST', signal: AbortSignal.timeout(o.timeoutMs ?? 120_000), headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] }, contents,
          ...(ferramentas.length ? { tools: [{ functionDeclarations: ferramentas }], toolConfig: { functionCallingConfig: { mode: semFerramentas ? 'NONE' : 'AUTO' } } } : {}),
        }),
      }).catch(e => { throw new ErroModelo(`Gemini sem resposta (${(e as Error).name})`) })
      if (!r.ok) throw await erroDe(r, 'Gemini')
      const j = await r.json()
      const partes: any[] = j?.candidates?.[0]?.content?.parts ?? []
      return {
        texto: partes.map(p => p.text ?? '').join(''),
        chamadas: partes.filter(p => p.functionCall).map((p, i) => ({ id: `chamada_${i}`, nome: String(p.functionCall.name), args: JSON.stringify(p.functionCall.args ?? {}), ...(p.thoughtSignature ? { assinatura: String(p.thoughtSignature) } : {}) })),
        // aqui a `saida` NÃO tem o raciocínio (thoughts vem à parte); o Gemini cobra os dois como saída
        uso: {
          entrada: j?.usageMetadata?.promptTokenCount ?? 0, saida: j?.usageMetadata?.candidatesTokenCount ?? 0,
          raciocinio: j?.usageMetadata?.thoughtsTokenCount ?? 0, cache: j?.usageMetadata?.cachedContentTokenCount ?? 0,
        },
      }
    }),
  }
}

/**
 * DeepSeek V4.1 Flash, a reserva do Muse (16/12/2026: a Meta tirou o contributor da API sem aviso e as IAs ficaram
 * mudas por horas). Mesma API de chat do Muse, então reaproveita o muse() com outro endereço. Raciocínio low: o
 * padrão dela é high, que gasta bem mais saída.
 */
export function deepseek(o: { chave: string; modelo?: string; tentativas?: number; fetch?: Fetch }): Modelo {
  const modelo = o.modelo ?? 'deepseek-flash'
  const m = muse({ chave: o.chave, modelo, raciocinio: 'low', tentativas: o.tentativas ?? 2, fetch: o.fetch, url: 'https://api.deepseek.com/chat/completions', rotulo: 'DeepSeek' })
  return { ...m, nome: `deepseek:${modelo}` }
}

let ultimoAvisoReserva = 0
/**
 * O principal responde; se ele falhar (depois das próprias tentativas), a reserva responde no lugar e a equipe MIP
 * recebe um aviso, no máximo um a cada 15 minutos por instância, pra não lotar o grupo quando o principal cai de vez.
 */
export function comReserva(principal: Modelo, reserva: Modelo | null, avisar?: (texto: string) => Promise<void>, agora: () => number = Date.now): Modelo {
  if (!reserva) return principal
  return {
    nome: principal.nome,
    async rodada(x) {
      try {
        return await principal.rodada(x)
      } catch (e) {
        if (avisar && agora() - ultimoAvisoReserva > 15 * 60_000) {
          ultimoAvisoReserva = agora()
          avisar(`⚠️ ${principal.nome} falhou (${(e as Error).message}). A resposta saiu pela reserva ${reserva.nome}. Novos avisos ficam calados por 15 min.`).catch(() => {})
        }
        return reserva.rodada(x)
      }
    },
  }
}
