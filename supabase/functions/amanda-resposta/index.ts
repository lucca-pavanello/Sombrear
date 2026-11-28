// amanda-resposta: chamada pela amanda-entrada depois da junção, com o cabeçalho x-amanda-chave.
// A lógica mora em ../_amanda (docs/amanda-em-codigo.md). Deploy: --no-verify-jwt.
import { tratarResposta } from '../_amanda/borda.ts'
import type { EnvAmanda } from '../_amanda/portas.ts'
const env = Deno.env.toObject() as unknown as EnvAmanda
// deno-lint-ignore no-explicit-any
Deno.serve((req) => tratarResposta(req, env, (p) => (globalThis as any).EdgeRuntime.waitUntil(p)))
