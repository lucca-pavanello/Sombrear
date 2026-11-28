// O extrator do CRM ("Amanda | CRM", 4YOzsi5c4kgFebId), chamado depois de cada resposta da Secretaria. Porte nó a
// nó do grafo vivo; os 5 nós Code rodam igual (vivo/codigo.ts). Só roda no modo ativo: ele grava crm_sombrear_ia e
// as etiquetas do Chatwoot, e na sombra quem está gravando é o n8n.
//
// Formato do analista conferido numa execução real (28/11/2026): sistema = o prompt (com `{{ $now }}` no fuso do
// n8n) + a instrução do parser estruturado do LangChain; usuário = JSON.stringify das trocas [{human, ai}] da
// memória (janela de 14). A resposta vem pela ferramenta `format_final_json_response`.
import { TEXTOS } from './vivo/textos.ts'
import { rodarNo, type Json, type DadosDosNos } from './rodar.ts'
import { renderizar } from './turno.ts'
import type { Portas } from './tipos.ts'
import crmFoto from '../../../amanda/n8n-vivo/crm.json' with { type: 'json' }

// deno-lint-ignore no-explicit-any
const NOS = (crmFoto as any).nodes as { name: string; parameters: Record<string, any> }[]
const no = (nome: string) => {
  const n = NOS.find((x) => x.name === nome)
  if (!n) throw new Error(`nó do CRM fora da foto: ${nome}`)
  return n
}

/** o texto que o parser estruturado do n8n põe no fim do sistema (visto na execução real) */
export const INSTRUCAO_PARSER = 'IMPORTANT: For your response to user, you MUST use the `format_final_json_response` tool with your complete answer formatted according to the required schema. Do not attempt to format the JSON manually - always use this tool. Your response will be rejected if it is not properly formatted through this tool. Only use this tool once you are ready to provide your final answer.'
export const JANELA_CRM: number = no('Postgres Chat Memory').parameters.contextWindowLength

/** "Chat Memory Manager" (simplificado): as trocas {human, ai} das últimas `janela` interações */
export function trocasDaMemoria(linhas: { message: unknown }[], janela = JANELA_CRM): { human?: string; ai?: string }[] {
  const msgs: { type: string; content: string }[] = []
  for (const l of linhas) {
    let m = l.message
    if (typeof m === 'string') { try { m = JSON.parse(m) } catch { continue } }
    const t = m as { type?: string; content?: unknown }
    if (t?.type === 'human' || t?.type === 'ai') msgs.push({ type: t.type, content: String(t.content ?? '') })
  }
  const ult = msgs.slice(-janela * 2)
  const out: { human?: string; ai?: string }[] = []
  for (const m of ult) {
    const atual = out[out.length - 1]
    if (m.type === 'human' || !atual || 'ai' in atual) out.push(m.type === 'human' ? { human: m.content } : { ai: m.content })
    else atual.ai = m.content
  }
  return out
}

/** o esquema da ferramenta do parser, do exemplo do nó "Structured Output Parser" (todas as chaves, tipo do exemplo) */
export function esquemaDoParser(): Json {
  const ex = JSON.parse(String(TEXTOS.crm.parser.jsonSchemaExample)) as Json
  const tipo = (v: unknown) => Array.isArray(v) ? 'array' : v === null ? 'string' : typeof v === 'object' ? 'object' : typeof v
  return { type: 'object', properties: Object.fromEntries(Object.entries(ex).map(([k, v]) => [k, { type: tipo(v) }])) }
}

/** a resposta do analista: os argumentos da ferramenta, ou o JSON do texto (o "conserto" do parser) */
export function saidaDoAnalista(j: Json | null): Json | null {
  // deno-lint-ignore no-explicit-any
  const m = (j as any)?.choices?.[0]?.message ?? {}
  const chamada = (m.tool_calls ?? []).find((c: any) => c?.function?.name === 'format_final_json_response')
  const bruto = chamada ? String(chamada.function.arguments ?? '') : String(m.content ?? '')
  const t = bruto.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  try {
    const o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
    return (o && typeof o === 'object' && 'output' in o && typeof o.output === 'object' ? o.output : o) as Json
  } catch { return null }
}

/** os campos do "Update a row1": cada um é `={{ $json.output.x }}` ou `={{ $now }}` */
export function camposDoUpdate(saida: Json, agora: Date): Json {
  const out: Json = {}
  for (const f of no('Update a row1').parameters.fieldsUi.fieldValues as { fieldId: string; fieldValue: string }[]) {
    const m = f.fieldValue.match(/^=\{\{ \$json\.output\.(\w+) \}\}$/)
    if (m) out[f.fieldId] = saida[m[1]]
    else if (f.fieldValue === '={{ $now }}') out[f.fieldId] = agora.toISOString()
    else throw new Error(`campo do Update a row1 que a Amanda em código não conhece: ${f.fieldValue}`)
  }
  return out
}

const enc = encodeURIComponent

/** o grafo do extrator. `chatwootUrl` troca a origem fixa que o "code_chatwoot | preparar" escreve */
export async function extrator(o: { identificadorLead: string; numberLead: string; p: Portas; agora: Date; chatwootUrl: string }): Promise<{ aviso?: string; etiquetas?: string[] }> {
  const { p, agora } = o
  const dados: DadosDosNos = {}
  dados['Edit Fields'] = { identificadorLead: o.identificadorLead, numberLead: o.numberLead }
  // "Update a row": toca o lead e devolve a linha
  await p.banco.atualizarLead(`identificador_usuario=eq.${enc(o.identificadorLead)}`, { identificador_usuario: o.identificadorLead, timestamp_ultima_msg: agora.toISOString() })
  const linha = await p.banco.lead(o.numberLead.replace('+', '')) ?? {}
  dados['Update a row'] = linha
  // "Chat Memory Manager" + "AI Agent"
  const trocas = trocasDaMemoria(await p.banco.memoria.ler(o.identificadorLead))
  dados['Chat Memory Manager'] = { messages: trocas as unknown as Json[], messagesCount: trocas.length }
  const sistema = renderizar(TEXTOS.crm.sistema, agora, 'prompt do analista do CRM') + '\n\n' + INSTRUCAO_PARSER
  const r = await p.completar({
    model: TEXTOS.modelo.model.value, reasoning_effort: TEXTOS.modelo.options.reasoningEffort,
    messages: [{ role: 'system', content: sistema }, { role: 'user', content: JSON.stringify(trocas) }],
    tools: [{ type: 'function', function: { name: 'format_final_json_response', description: 'Use this tool to format your final response to the user', parameters: esquemaDoParser() } }],
  })
  const saida = saidaDoAnalista(r)
  if (!saida) throw new Error('o analista do CRM não devolveu o JSON')
  // "code_merge | preservar_crm" → "code_score | filtro_de_lead" → "Update a row1"
  const [merge] = await rodarNo('crm::code_merge | preservar_crm', { entrada: [{ output: saida }], dados, agora })
  dados['code_merge | preservar_crm'] = merge
  const [score] = await rodarNo('crm::code_score | filtro_de_lead', { entrada: [merge], dados, agora })
  dados['code_score | filtro_de_lead'] = score
  const out = (score.output ?? {}) as Json
  await p.banco.atualizarLead(`identificador_usuario=eq.${enc(o.identificadorLead)}`, camposDoUpdate(out, agora))
  const atualizada = await p.banco.lead(o.numberLead.replace('+', '')) ?? {}
  dados['Update a row1'] = atualizada
  const ret: { aviso?: string; etiquetas?: string[] } = {}

  // ramo 1: "config | aviso fechamento" → "code_aviso | quer_fechar" → grupo → carimbo
  const config = await p.banco.tabela('config_automacoes')
  dados['config | aviso fechamento'] = config
  const avisos = await rodarNo('crm::code_aviso | quer_fechar', { entrada: config.length ? config : [{}], dados, agora })
  if (avisos.length && avisos[0].texto) {
    const a = avisos[0]
    const ok = await p.avisos.grupo(String(a.texto), 'crm | lead quer fechar')
    ret.aviso = String(a.texto)
    // "if_aviso_enviado" → "if_tipo_fechar" → "crm | carimbar aviso"
    if (ok && a.tipo === 'fechar' && a.lead_id) await p.banco.atualizarLead(`id=eq.${enc(String(a.lead_id))}`, { avisado_fechamento_em: agora.toISOString() })
  }

  // ramo 2: "code_chatwoot | preparar" → contato → etiquetas → "code_chatwoot | juntar etiquetas" → gravar → carimbo
  const [prep] = await rodarNo('crm::code_chatwoot | preparar', { dados, agora })
  if (prep) {
    dados['code_chatwoot | preparar'] = prep
    const origem = (u: unknown) => String(u ?? '').replace(/^https?:\/\/[^/]+/, o.chatwootUrl)
    await p.chatwoot.atualizarContato(origem(prep.url_contato), prep.body_contato as Json).catch(() => false)
    const lidas = await p.chatwoot.lerEtiquetas(origem(prep.url_labels)).catch(() => null)
    const juntas = await rodarNo('crm::code_chatwoot | juntar etiquetas', { entrada: [lidas ?? {}], dados, agora })
    if (juntas.length) {
      const j = juntas[0]
      const gravou = await p.chatwoot.gravarEtiquetas(origem(j.url_labels), j.labels as string[]).catch(() => false)
      ret.etiquetas = j.labels as string[]
      if (gravou && j.lead_id) await p.banco.atualizarLead(`id=eq.${enc(String(j.lead_id))}`, { chatwoot_labels: j.assinatura }).catch(() => {})
    }
  }
  // ramo 3 ("if_tem_retomada" → "crm | gravar retomada"): o If lê `$json.output.retomar_em` da linha que o
  // "Update a row1" devolve, e a linha não tem `output`. No vivo o ramo nunca roda; aqui também não (igual ao vivo).
  return ret
}
