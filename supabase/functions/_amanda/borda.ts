// As duas edge functions da Amanda (amanda-entrada e amanda-resposta), como as do motor do MIP: deploy com
// --no-verify-jwt (o Chatwoot não manda JWT) e a chave na URL do webhook. A entrada responde 200 na hora e segue em
// segundo plano; depois da junção chama a resposta numa invocação nova (cada uma tem o próprio limite de tempo).
import { entrada, resposta, type Continuacao } from './amanda.ts'
import { config, criarPortas, type EnvAmanda } from './portas.ts'
import type { Portas } from './tipos.ts'

type SegundoPlano = (p: Promise<unknown>) => void

/** comparação em tempo constante (copiado de motor/borda/borda.ts, chaveConfere) */
export function chaveConfere(recebida: string | null, certa: string): boolean {
  if (!recebida || !certa || recebida.length !== certa.length) return false
  let d = 0
  for (let i = 0; i < certa.length; i++) d |= recebida.charCodeAt(i) ^ certa.charCodeAt(i)
  return d === 0
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

export async function tratarEntrada(req: Request, env: EnvAmanda, segundoPlano: SegundoPlano, f: typeof fetch = fetch, portas?: Portas): Promise<Response> {
  if (req.method !== 'POST') return json({ erro: 'método' }, 405)
  if (!chaveConfere(new URL(req.url).searchParams.get('chave'), env.AMANDA_CHAVE)) return json({ erro: 'chave' }, 401)
  const corpo = await req.json().catch(() => null)
  if (!corpo) return json({ erro: 'corpo' }, 400)
  const p = portas ?? criarPortas(env, f)
  const cfg = config(env)
  segundoPlano((async () => {
    const r = await entrada(corpo, cfg, p)
    if (!r.continuar) return
    await p.esperar(cfg.esperas.juncao * 1000)
    const base = env.SUPABASE_URL.replace(/\/+$/, '')
    const res = await f(`${base}/functions/v1/amanda-resposta`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-amanda-chave': env.AMANDA_CHAVE },
      body: JSON.stringify({ corpo, continuar: r.continuar }),
    }).catch((e) => e as Error)
    if (res instanceof Response && res.ok) return
    const motivo = res instanceof Response ? `HTTP ${res.status}` : res.message
    throw new Error(`a amanda-resposta não foi chamada (${motivo}): a mensagem ficou sem resposta`)
  })().catch(async (e) => {
    const texto = `🚨 Amanda (entrada): ${(e as Error).message}`
    console.error(texto)
    // alerta() registra em amanda_avisos, enviado ou não
    await p.avisos.alerta(texto).catch(() => false)
  }))
  return json({ ok: true })
}

export async function tratarResposta(req: Request, env: EnvAmanda, segundoPlano: SegundoPlano, f: typeof fetch = fetch, portas?: Portas): Promise<Response> {
  if (req.method !== 'POST') return json({ erro: 'método' }, 405)
  if (!chaveConfere(req.headers.get('x-amanda-chave'), env.AMANDA_CHAVE)) return json({ erro: 'chave' }, 401)
  const b = await req.json().catch(() => null) as { corpo?: unknown; continuar?: Continuacao } | null
  if (!b?.corpo || !b.continuar) return json({ erro: 'corpo' }, 400)
  const p = portas ?? criarPortas(env, f)
  segundoPlano(resposta(b.corpo as never, b.continuar, config(env), p).catch((e) => p.avisos.alerta(`🚨 Amanda (resposta): ${(e as Error).message}`).catch(() => false)))
  return json({ ok: true })
}
