// As 5 ferramentas da Secretaria, com nome, descrição e parâmetros tirados dos nós toolWorkflow vivos.
//  - sobreEmpresa, Consultor_Ambientes, Catalogo_Sombrear, quebra_objecoes: sub-workflows de 4 nós (um Basic LLM
//    Chain com o conhecimento fixo no prompt). Aqui: uma chamada ao Muse com o mesmo prompt.
//  - Calcular_Orçamento: o roteador e as calculadoras (orcamento.ts).
// O que o toolWorkflow entrega ao modelo é o JSON do último nó do sub-workflow: `{"text": ...}` no LLM Chain.
import type { DefFerramenta } from '../_motor/modelo.ts'
import type { Executar } from '../_motor/laco.ts'
import { TEXTOS } from './vivo/textos.ts'
import { renderizar } from './turno.ts'
import { calcularOrcamento } from './orcamento.ts'
import type { ModoAmanda, Portas } from './tipos.ts'

type Param = { ia?: string; descricao?: string; tipo?: string; expressao?: string }

/** definição pro modelo: cada $fromAI vira uma propriedade (o n8n não marca nenhuma como obrigatória) */
export function definicoes(): DefFerramenta[] {
  return TEXTOS.ferramentas.map((f) => {
    const properties: Record<string, unknown> = {}
    for (const p of Object.values(f.parametros) as Param[]) {
      if (!p.ia) continue
      properties[p.ia] = { type: p.tipo === 'number' ? 'number' : 'string', description: p.descricao }
    }
    return { name: f.no, description: f.descricao, parameters: { type: 'object', properties } }
  })
}

export const SUBAGENTES = TEXTOS.subagentes as Record<string, string>

/** "Basic LLM Chain" do sub-workflow: sistema = o prompt do nó, usuário = a pergunta */
export async function perguntarSubagente(nome: string, pergunta: string, p: Portas, agora: Date): Promise<string> {
  const prompt = SUBAGENTES[nome]
  if (!prompt) throw new Error(`sub-agente desconhecido: ${nome}`)
  const modelo = TEXTOS.modelo.model.value
  const r = await p.completar({
    model: modelo, reasoning_effort: TEXTOS.modelo.options.reasoningEffort,
    messages: [{ role: 'system', content: renderizar(prompt, agora, `prompt do ${nome}`) }, { role: 'user', content: String(pergunta ?? '') }],
  })
  // deno-lint-ignore no-explicit-any
  const texto = String((r as any)?.choices?.[0]?.message?.content ?? '')
  if (!texto) throw new Error(`${nome} não respondeu`)
  return texto
}

export function executor(o: { identificadorLead: string; modo: ModoAmanda; p: Portas; agora: Date }): Executar {
  return async (nome, args) => {
    if (nome === 'Calcular_Orçamento') return JSON.stringify(await calcularOrcamento(args, o))
    if (nome in SUBAGENTES) return JSON.stringify({ text: await perguntarSubagente(nome, String(args.pergunta_do_cliente ?? ''), o.p, o.agora) })
    throw new Error(`ferramenta desconhecida: ${nome}`)
  }
}
