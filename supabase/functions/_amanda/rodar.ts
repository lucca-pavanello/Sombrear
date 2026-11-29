// Roda o código de um nó Code da foto (vivo/codigo.ts) com o que o n8n daria a ele: `$('nó')`, `$input`,
// `$getWorkflowStaticData` e `this.helpers.httpRequest`. É a ponte que deixa o código vivo rodar igual aqui.
import { CODIGO } from './vivo/codigo.ts'

export type Json = Record<string, unknown>
/** o que cada `$('nó')` devolve: um objeto (1 item) ou uma lista de itens */
export type DadosDosNos = Record<string, Json | Json[]>
export type PedidoHttp = { method?: string; url: string; headers?: Record<string, string>; body?: unknown; json?: boolean; timeout?: number }
export type Helpers = { httpRequest(p: PedidoHttp): Promise<unknown> }

export type Rodar = {
  entrada?: Json[]
  dados?: DadosDosNos
  /** `$getWorkflowStaticData('global')`: o objeto é mutado pelo nó; quem chama grava depois */
  estado?: Record<string, unknown>
  helpers?: Helpers
  agora?: Date
}

export type ChaveNo = keyof typeof CODIGO

/** `$('nó')` do n8n: first/all/item; nó sem dado lança (como o n8n, quando o nó não rodou) */
export function cifrao(dados: DadosDosNos) {
  return (nome: string) => {
    if (!(nome in dados)) throw new Error(`nó sem dado: ${nome}`)
    const v = dados[nome]
    const itens = (Array.isArray(v) ? v : [v]).map((json) => ({ json }))
    return { first: () => itens[0], last: () => itens[itens.length - 1], all: () => itens, item: itens[0] }
  }
}

/** Date com o relógio parado: o código do nó lê `new Date()` e `Date.now()` */
export function dataParada(agora: Date): DateConstructor {
  const t = agora.getTime()
  class D extends Date {
    // deno-lint-ignore no-explicit-any
    constructor(...a: any[]) { if (a.length) super(...(a as [string])); else super(t) }
    static override now() { return t }
  }
  return D as unknown as DateConstructor
}

const SILENCIO = { log: () => {}, warn: () => {}, error: () => {} }
const SEM_HTTP: Helpers = { httpRequest: () => Promise.reject(new Error('httpRequest sem porta neste nó')) }

/** roda o nó e devolve os `json` dos itens que ele retornou */
export async function rodarNo(chave: ChaveNo, o: Rodar = {}): Promise<Json[]> {
  const f = CODIGO[chave] as unknown as (this: { helpers: Helpers }, ...a: unknown[]) => Promise<unknown>
  if (!f) throw new Error(`nó não gerado: ${String(chave)}`)
  const entrada = (o.entrada ?? [{}]).map((json) => ({ json }))
  const $input = { first: () => entrada[0], last: () => entrada[entrada.length - 1], all: () => entrada, item: entrada[0] }
  const estado = o.estado ?? {}
  const D = o.agora ? dataParada(o.agora) : Date
  const r = await f.call({ helpers: o.helpers ?? SEM_HTTP }, cifrao(o.dados ?? {}), $input, () => estado, D, SILENCIO)
  const itens = Array.isArray(r) ? r : r ? [r] : []
  return itens.map((i) => ((i && typeof i === 'object' && 'json' in (i as Json)) ? (i as { json: Json }).json : (i as Json)))
}
