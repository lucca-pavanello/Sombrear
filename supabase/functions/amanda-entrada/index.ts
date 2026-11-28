// amanda-entrada: webhook da conta 1 do Chatwoot (message_created), com ?chave=<AMANDA_CHAVE> na URL.
// A lógica mora em ../_amanda (docs/amanda-em-codigo.md). Deploy: --no-verify-jwt. Nasce desligada: amanda_controle.modo.
import { tratarEntrada } from '../_amanda/borda.ts'
import type { EnvAmanda } from '../_amanda/portas.ts'
const env = Deno.env.toObject() as unknown as EnvAmanda
// deno-lint-ignore no-explicit-any
Deno.serve((req) => tratarEntrada(req, env, (p) => (globalThis as any).EdgeRuntime.waitUntil(p)))
