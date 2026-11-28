// A ferramenta Calcular_Orçamento: o sub-workflow "Amanda | Roteador de orçamentos" e as 8 "Amanda | Calc *".
// Tudo ali é determinístico (as calculadoras não usam IA desde 14/08): nós Code lendo as tabelas precos_*. O
// código dos nós roda igual (vivo/codigo.ts); o grafo das calculadoras é percorrido aqui a partir da foto, e
// tipo de nó ou parâmetro que este arquivo não conhece LANÇA, pra mudança no n8n não passar calada.
//
// Por que não o simulador do dash (src/lib/simulador.ts) no lugar das calculadoras (avaliado em 28/11/2026):
// a saída da ferramenta é o que o prompt da Secretaria lê (valor, opcionais.bando, instalação, o rodapé do
// ORÇAMENTO), e as calculadoras vivas têm regra que o simulador não tem (aumento do vão +0,20, "MAIS BARATO" por
// família, cortina pela tabela de cortina, Romana). Trocar o motor de cálculo junto com a virada mistura duas
// mudanças: se o preço sair diferente no primeiro dia, não dá pra saber se foi a virada ou o motor. A troca pelo
// simulador fica como passo seguinte, com o teste de três motores (docs/amanda-em-codigo.md).
import { rodarNo, type ChaveNo, type Json, type DadosDosNos } from './rodar.ts'
import { helpersDaAmanda } from './handoff.ts'
import type { ModoAmanda, Portas } from './tipos.ts'
// a foto vai junto no deploy (só os workflows das calculadoras e do roteador, sem segredo)
import calcRolo from '../../../amanda/n8n-vivo/sub-calc-rolo.json' with { type: 'json' }
import calcRoloMotorizado from '../../../amanda/n8n-vivo/sub-calc-rolo-motorizado.json' with { type: 'json' }
import calcDouble from '../../../amanda/n8n-vivo/sub-calc-double.json' with { type: 'json' }
import calcRomana from '../../../amanda/n8n-vivo/sub-calc-romana.json' with { type: 'json' }
import calcPhAluminio from '../../../amanda/n8n-vivo/sub-calc-ph-aluminio.json' with { type: 'json' }
import calcPv from '../../../amanda/n8n-vivo/sub-calc-pv.json' with { type: 'json' }
import calcPh50 from '../../../amanda/n8n-vivo/sub-calc-ph-50mm.json' with { type: 'json' }
import calcCortina from '../../../amanda/n8n-vivo/sub-calc-cortina.json' with { type: 'json' }
import roteador from '../../../amanda/n8n-vivo/sub-roteador-de-orcamentos.json' with { type: 'json' }

// deno-lint-ignore no-explicit-any
type No = { name: string; type: string; parameters: Record<string, any> }
type Fluxo = { _foto: { id: string }; nodes: No[]; connections: Record<string, { main?: { node: string }[][] }> }
const ROTEADOR = roteador as unknown as Fluxo

/**
 * saída do Switch do roteador (o Modelo que a IA mandou) -> calculadora, lido da foto: regra i do Switch, nó
 * Execute Workflow ligado na saída i, id do workflow dele. Mudou o roteador no n8n, muda aqui sozinho.
 */
export const CALCULADORAS: Record<string, { arquivo: string; fluxo: Fluxo }> = (() => {
  const fotos: Record<string, [string, Fluxo]> = {}
  for (const [arq, f] of [['sub-calc-rolo', calcRolo], ['sub-calc-rolo-motorizado', calcRoloMotorizado], ['sub-calc-double', calcDouble],
    ['sub-calc-romana', calcRomana], ['sub-calc-ph-aluminio', calcPhAluminio], ['sub-calc-pv', calcPv], ['sub-calc-ph-50mm', calcPh50],
    ['sub-calc-cortina', calcCortina]] as [string, unknown][]) fotos[(f as Fluxo)._foto.id] = [arq, f as Fluxo]
  const sw = ROTEADOR.nodes.find((n) => n.name === 'Switch')!
  const out: Record<string, { arquivo: string; fluxo: Fluxo }> = {}
  sw.parameters.rules.values.forEach((r: { conditions: { conditions: { leftValue: string; rightValue: string }[] } }, i: number) => {
    const c = r.conditions.conditions[0]
    if (c.leftValue !== '={{ $json.Modelo }}') throw new Error('Switch do roteador mudou: a regra não lê $json.Modelo')
    const alvo = ROTEADOR.connections.Switch?.main?.[i]?.[0]?.node
    const id = ROTEADOR.nodes.find((n) => n.name === alvo)?.parameters.workflowId?.value
    if (!fotos[id]) throw new Error(`calculadora ${id} (${alvo}) fora da foto: rodar scripts/amanda/foto-n8n.mjs`)
    out[c.rightValue] = { arquivo: fotos[id][0], fluxo: fotos[id][1] }
  })
  return out
})()

/** lê uma tabela uma vez por rodada da ferramenta */
type Tabelas = (nome: string) => Promise<Json[]>
export function tabelasDaRodada(p: Portas): Tabelas {
  const cache = new Map<string, Promise<Json[]>>()
  return (nome) => { if (!cache.has(nome)) cache.set(nome, p.banco.tabela(nome)); return cache.get(nome)! }
}

// ── Set "Edit Fields": só `={{ $json.x }}` / `={{ $json["x"] }}`, com a conversão de tipo do nó ──
function campoSimples(valor: string): string {
  const m = String(valor).match(/^=\{\{ \$json(?:\.(\w+)|\["([^"]+)"\]) \}\}$/)
  if (!m) throw new Error(`Set com expressão que a Amanda em código não conhece: ${valor}`)
  return m[1] ?? m[2]
}
function converter(v: unknown, tipo: string): unknown {
  if (v === undefined || v === null) return v
  if (tipo === 'string') return typeof v === 'object' ? JSON.stringify(v) : String(v)
  if (tipo === 'number') return typeof v === 'number' ? v : Number(v)
  if (tipo === 'boolean') return v === true || v === 'true'
  throw new Error(`tipo de campo do Set desconhecido: ${tipo}`)
}
export function rodarSet(no: No, item: Json): Json {
  const out: Json = {}
  for (const a of no.parameters.assignments.assignments) out[a.name] = converter(item[campoSimples(a.value)], a.type)
  return out
}

/**
 * percorre uma calculadora a partir do gatilho: Set, Supabase getAll, Code, If (`_valido`) e Switch (Whats).
 * Devolve os itens do último nó que rodou. Nó que devolve 0 itens para o ramo, como no n8n.
 */
export async function rodarCalculadora(arquivo: string, fluxo: Fluxo, item: Json, tabelas: Tabelas): Promise<Json[]> {
  const porNome = new Map(fluxo.nodes.map((n) => [n.name, n]))
  const dados: DadosDosNos = {}
  const gatilho = fluxo.nodes.find((n) => n.type === 'n8n-nodes-base.executeWorkflowTrigger')
  if (!gatilho) throw new Error(`${arquivo}: sem gatilho`)
  let atual = gatilho.name
  let itens: Json[] = [item]
  dados[atual] = itens
  for (let passo = 0; passo < 40; passo++) {
    const saidas = fluxo.connections[atual]?.main ?? []
    let saida = 0
    const no = porNome.get(atual)!
    if (no.type === 'n8n-nodes-base.if') saida = condicaoValido(no, itens) ? 0 : 1
    if (no.type === 'n8n-nodes-base.switch') {
      saida = saidaDoSwitchWhats(no, dados)
      if (saida < 0) return []
    }
    const prox = saidas[saida]?.[0]?.node
    if (!prox) return itens
    const n = porNome.get(prox)
    if (!n) throw new Error(`${arquivo}: nó ${prox} não existe`)
    if (n.type === 'n8n-nodes-base.set') itens = itens.map((i) => rodarSet(n, i))
    else if (n.type === 'n8n-nodes-base.supabase') {
      if (n.parameters.operation !== 'getAll' || n.parameters.filterType !== 'none') throw new Error(`${arquivo}/${n.name}: Supabase que não é getAll sem filtro`)
      itens = await tabelas(String(n.parameters.tableId))
    } else if (n.type === 'n8n-nodes-base.code') itens = await rodarNo(`${arquivo}::${n.name}` as ChaveNo, { entrada: itens, dados })
    else if (n.type === 'n8n-nodes-base.if' || n.type === 'n8n-nodes-base.switch') { /* decide no próximo passo, com os mesmos itens */ }
    else throw new Error(`${arquivo}: tipo de nó que a Amanda em código não conhece: ${n.type} (${n.name})`)
    // alwaysOutputData (ligado nos Supabase das calculadoras): o n8n solta um item vazio e segue, em vez de parar
    if (!itens.length && (n as { alwaysOutputData?: boolean }).alwaysOutputData) itens = [{}]
    dados[n.name] = itens
    atual = n.name
    if (!itens.length) return []
  }
  throw new Error(`${arquivo}: grafo longo demais`)
}
function condicaoValido(no: No, itens: Json[]): boolean {
  const c = no.parameters.conditions.conditions
  if (c.length !== 1 || c[0].leftValue !== '={{ $json._valido }}' || c[0].operator?.operation !== 'true') throw new Error(`If que a Amanda em código não conhece: ${no.name}`)
  return itens[0]?._valido === true
}
function saidaDoSwitchWhats(no: No, dados: DadosDosNos): number {
  const ef = dados['Edit Fields']
  const whats = (Array.isArray(ef) ? ef[0] : ef)?.Whats
  const regras = no.parameters.rules.values as any[]
  for (let i = 0; i < regras.length; i++) {
    const c = regras[i].conditions.conditions
    if (c.length !== 1 || !/^=\{\{ \$\('Edit Fields'\)\.(first\(\)|item)\.json\.Whats \}\}$/.test(c[0].leftValue) || c[0].operator?.operation !== 'equals') {
      throw new Error(`Switch que a Amanda em código não conhece: ${no.name}`)
    }
    if (whats === c[0].rightValue) return i
  }
  return -1
}

/** os argumentos da IA viram a entrada do roteador, com os nomes do toolWorkflow ("Cor Ferragem", "Medida Final"...) */
export function entradaDoRoteador(args: Record<string, unknown>, identificadorLead: string): Json {
  const s = (k: string) => (args[k] === undefined || args[k] === null ? '' : args[k])
  return {
    Modelo: s('modelo'), Altura: s('altura'), Largura: s('largura'), Tecido: s('tecido'), Ambiente: s('ambiente'),
    Quantidade: args.quantidade === undefined || args.quantidade === null || args.quantidade === '' ? '' : Number(args.quantidade),
    Acabamento: s('acabamento'), Client: identificadorLead, 'Cor Ferragem': s('cor_ferragem'),
    'Cortina Tipo': s('cortina_tipo'), 'Cortina Suporte': s('cortina_suporte'), 'Cortina Forro': s('cortina_forro'),
    'Cortina Franzido': s('cortina_franzido'), 'Cortina Colocacao': s('cortina_colocacao'), 'Medida Final': s('medida_final'), 'Cortina Porta': s('cortina_porta'),
  }
}

/** "if_economico | detectar_gatilho": tecido genérico ("mais barato", "tanto faz") ou vazio, fora a cortina */
export function economico(a: Json): boolean {
  const t1 = a.Modelo === 'Cortina' ? '' : a.Tecido
  const t2 = a.Modelo === 'Cortina' ? 'cortina-nao-entra' : a.Tecido
  const rx = /(mais\s*barat|a\s*partir|qualquer|tanto\s*faz|n[aã]o\s*sei|indiferente|mais\s*em\s*conta)/i
  return rx.test(String(t1 ?? '')) || t2 === undefined || t2 === null || String(t2) === ''
}

/**
 * O roteador inteiro. Devolve o JSON do último nó ("Code in JavaScript"), que é o que o toolWorkflow entrega à
 * Secretaria. `orcamentos_sombrear_ia` só recebe a linha no modo ativo (na sombra o "Create a row" é simulado).
 */
export async function calcularOrcamento(args: Record<string, unknown>, o: { identificadorLead: string; modo: ModoAmanda; p: Portas; agora: Date }): Promise<Json> {
  const tabelas = tabelasDaRodada(o.p)
  const gatilho = 'When Executed by Agente IA | Sombrear'
  const inp = entradaDoRoteador(args, o.identificadorLead)
  const dados: DadosDosNos = { [gatilho]: inp }
  const colocacao = await tabelas('precos_colocacao')
  dados.Ler_Colocacao = colocacao
  if (!colocacao.length) throw new Error('precos_colocacao vazia: o n8n pararia aqui')
  const adapter = await rodarNo('sub-roteador-de-orcamentos::Adapter_Input', { entrada: colocacao, dados })
  dados.Adapter_Input = adapter
  let itens = adapter
  if (economico(adapter[0] ?? {})) {
    const orig = await rodarNo('sub-roteador-de-orcamentos::code_eco_itens | originais', { entrada: adapter, dados })
    dados['code_eco_itens | originais'] = orig
    for (const [no, tabela] of [['supa_eco_modelos', 'precos_tecido_modelos'], ['supa_eco_tecidos', 'precos_tecidos_vigentes'], ['supa_eco_artigos', 'precos_artigos'], ['supa_eco_ph50', 'precos_ph50']]) {
      dados[no] = await tabelas(tabela)
    }
    itens = await rodarNo('sub-roteador-de-orcamentos::code_resolver | tecido_mais_barato', { entrada: dados.supa_eco_ph50 as Json[], dados })
  }
  dados['merge_economico | juntar_fluxos'] = itens
  const resultados: Json[] = []
  for (const it of itens) {
    const calc = CALCULADORAS[String(it.Modelo)]
    if (!calc) continue   // o Switch do roteador não tem saída pra outro modelo: o item morre ali
    resultados.push(...await rodarCalculadora(calc.arquivo, calc.fluxo, it, tabelas))
  }
  if (!resultados.length) throw new Error('nenhuma calculadora devolveu item: o n8n pararia antes do "Create a row"')
  dados.Merge = resultados
  if (o.modo === 'ativo') {
    for (const r of resultados) {
      await o.p.banco.inserir('orcamentos_sombrear_ia', {
        modelo: inp.Modelo, ambiente: inp.Ambiente, quantidade: inp.Quantidade, identificador_whats: inp.Client,
        valor_venda_total_base: Number(r.valor_venda) || 0, custo_total_base: Number(r.custo) || 0,
        largura: Number((adapter[0] ?? {}).Larg) || null, altura: Number((adapter[0] ?? {}).Alt) || null,
        tecido: inp.Tecido, acabamento: r.acabamentos || '',
      })
    }
  }
  dados['Create a row'] = resultados
  const [saida] = await rodarNo('sub-roteador-de-orcamentos::Code in JavaScript', {
    entrada: resultados, dados, agora: o.agora, helpers: helpersDaAmanda(o.p, o.modo, 'roteador | erro de cálculo'),
  })
  return saida ?? {}
}
