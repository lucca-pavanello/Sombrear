// "code_handoff | pedido_ou_pessoa": o handoff determinístico (pedido em andamento, Stella/atendente, cortina)
// com as frases FIXAS. Roda o código vivo do nó (vivo/codigo.ts), sem reescrever: as frases e as regras ficam
// iguais às do n8n por construção. O que muda é só o que o nó usa de fora:
//  - `$getWorkflowStaticData('global')` (memória das perguntas de cortina): vira a linha `n8n_global:<conversa>` de amanda_estado;
//  - o envio direto pro grupo pela Uazapi da loja (pedido misto de cortina): vira o canal de avisos (avisos.ts).
import { rodarNo, type Json, type Helpers, type PedidoHttp } from './rodar.ts'
import type { CorpoWebhook, ModoAmanda, Portas } from './tipos.ts'
import type { Si4 } from './turno.ts'

export type Handoff = {
  handoff: boolean; legado?: boolean; etapa: string; motivo: string; resposta: string; avisar_grupo: boolean; alerta: string
  labels_novas: string[]; nome_cliente: string; contexto_ia?: string
}

/**
 * a memória do nó é por conversa (todas as chaves dele terminam em `_<id_conversa>`), então cada conversa tem a
 * sua linha: `n8n_global:<conversa>`. Uma linha só pra todos seria um ler-mudar-gravar disputado entre telefones
 * diferentes, e a trava é por telefone.
 */
export const chaveEstado = (conversa: unknown) => `n8n_global:${String(conversa ?? '')}`

/**
 * `this.helpers.httpRequest` dos nós vivos. Os únicos envios que o código vivo faz são avisos pro grupo pela
 * Uazapi da loja (o número da foto vira <grupo>); aqui eles vão pelo canal de avisos, e só no modo ativo.
 * Qualquer outra chamada lança: é coisa nova no n8n que a Amanda em código ainda não sabe fazer.
 */
export function helpersDaAmanda(p: Portas, modo: ModoAmanda, origem: string, enviados: string[] = []): Helpers {
  return {
    async httpRequest(r: PedidoHttp) {
      // deno-lint-ignore no-explicit-any
      const corpo = (r.body ?? {}) as any
      if (/uazapi\.com\/send\/text$/.test(r.url) && /@g\.us$/.test(String(corpo.number ?? ''))) {
        enviados.push(String(corpo.text ?? ''))
        if (modo !== 'ativo') return { simulado: true }
        const ok = await p.avisos.grupo(String(corpo.text ?? ''), origem)
        if (!ok) throw new Error('aviso pro grupo não saiu')
        return { ok: true }
      }
      throw new Error(`httpRequest que a Amanda em código não conhece: ${r.method ?? 'GET'} ${r.url}`)
    },
  }
}

/**
 * roda o nó com os dados da rodada; a memória do workflow é lida e gravada em volta. Grava também na sombra: a
 * tabela é só da Amanda em código (o n8n tem a dele), e sem gravar a sombra perderia o "já perguntei se é cortina".
 */
export async function decidirHandoff(o: {
  si4: Si4; body: CorpoWebhook; msgLead: string; lead: Json | null; modo: ModoAmanda; p: Portas; agora: Date
}): Promise<{ h: Handoff; avisosEnviados: string[] }> {
  const chave = chaveEstado(o.si4.id_conversa)
  const salvo = await o.p.banco.estado.ler(chave)
  const estado = (salvo?.valor && typeof salvo.valor === 'object' ? { ...(salvo.valor as Json) } : {}) as Record<string, unknown>
  const antes = JSON.stringify(estado)
  const enviados: string[] = []
  const [h] = await rodarNo('agente::code_handoff | pedido_ou_pessoa', {
    dados: {
      setarInfo4: { msg: o.si4 as unknown as Json },
      Webhook3: { body: o.body },
      setarInfo: { msgLead: o.msgLead },
      // sem lead o Supabase do n8n não devolve item e o nó cai no catch: `{}` dá o mesmo resultado
      PuxarNumeroLead: o.lead ?? {},
    },
    estado, agora: o.agora, helpers: helpersDaAmanda(o.p, o.modo, 'handoff | pedido misto de cortina', enviados),
  })
  if (JSON.stringify(estado) !== antes) await o.p.banco.estado.gravar(chave, estado)
  return { h: h as unknown as Handoff, avisosEnviados: enviados }
}
