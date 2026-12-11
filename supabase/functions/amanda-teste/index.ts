// amanda-teste: a conversa de teste da sub-aba "Testar IA" do Agente IA. Responde como a Amanda responderia
// (mesmo prompt, ferramentas e modelo, lidos da foto do n8n) e não manda nada pra ninguém.
// A lógica mora em ../_amanda/bordaTeste.ts e ../_amanda/teste.ts. Deploy: --no-verify-jwt (o JWT é conferido lá).
import { tratarTeste, type EnvTeste } from '../_amanda/bordaTeste.ts'
import { ADMIN_EMAIL } from '../../../src/lib/constants.ts'
const env = Deno.env.toObject() as unknown as EnvTeste
Deno.serve((req) => tratarTeste(req, env, { adminEmail: ADMIN_EMAIL }))
