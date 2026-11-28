// CÓPIA de be-authority-ecossistema/plataforma/motor (scripts/amanda/copiar-motor.mjs). NÃO EDITAR AQUI: muda lá e roda de novo.
// Etapas 11-12 do motor: o laço do agente (o que o nó "Secretaria" do n8n fazia, um
// Tools Agent do LangChain) e a memória no formato da tabela n8n_chat_histories.
import type { DefFerramenta, Modelo, MsgModelo, Uso } from './modelo.ts'

/** maxIterations do nó "Secretaria" */
export const MAX_VOLTAS = 15
/** o LangChain devolve isto quando as voltas acabam; o "🧩 resposta | capturar" transforma em vazio */
export const PAROU_NAS_VOLTAS = 'Agent stopped due to max iterations.'

export type Passo = { nome: string; args: string; resultado: string; ok: boolean; ms: number }
export type Executar = (nome: string, args: Record<string, unknown>) => Promise<string>

/**
 * Uma rodada do agente: o modelo pede ferramentas até responder em texto. Ferramenta que
 * falha devolve o erro pro modelo (como o n8n), não derruba a rodada. Voltas esgotadas
 * devolvem `PAROU_NAS_VOLTAS`.
 */
export async function rodarAgente(o: {
  modelo: Modelo; sistema: string; historico: MsgModelo[]; entrada: string
  ferramentas: DefFerramenta[]; executar: Executar; maxVoltas?: number
}): Promise<{ saida: string; passos: Passo[]; uso: Uso; voltas: number }> {
  const mensagens: MsgModelo[] = [...o.historico, { role: 'user', content: o.entrada }]
  const passos: Passo[] = []
  const uso: Uso = { entrada: 0, saida: 0 }
  const max = o.maxVoltas ?? MAX_VOLTAS
  for (let volta = 1; volta <= max; volta++) {
    const r = await o.modelo.rodada({ sistema: o.sistema, mensagens, ferramentas: o.ferramentas })
    uso.entrada += r.uso.entrada; uso.saida += r.uso.saida
    if (!r.chamadas.length) return { saida: r.texto, passos, uso, voltas: volta }
    mensagens.push({ role: 'assistant', content: r.texto || null, tool_calls: r.chamadas })
    // em ordem, uma por vez, como o AgentExecutor
    for (const c of r.chamadas) {
      const t0 = Date.now()
      let resultado: string, ok = true
      try {
        let args: Record<string, unknown> = {}
        try { args = JSON.parse(c.args || '{}') ?? {} } catch { throw new Error('argumentos não são JSON') }
        resultado = await o.executar(c.nome, args)
      } catch (e) {
        ok = false
        resultado = `Erro ao executar a ferramenta ${c.nome}: ${(e as Error).message}`
      }
      passos.push({ nome: c.nome, args: c.args, resultado, ok, ms: Date.now() - t0 })
      mensagens.push({ role: 'tool', tool_call_id: c.id, nome: c.nome, content: resultado })
    }
  }
  return { saida: PAROU_NAS_VOLTAS, passos, uso, voltas: max }
}

// ── memória ──────────────────────────────────────────────────────────────────
// Mesma tabela e mesmo formato do nó "🧠 Postgres | memória da conversa" (LangChain
// PostgresChatMessageHistory): session_id = identificador do lead, message = {type, content, ...}.
// O extrator, a análise de conversas (0066) e o resgate (0068) leem `type` e `content`.

/** contextWindowLength do nó: 8 interações, ou seja, as últimas 16 mensagens */
export const JANELA_MEMORIA = 8

export type LinhaMemoria = { type: 'human' | 'ai'; content: string; [k: string]: unknown }

/**
 * linhas da tabela (em ordem de id) -> histórico pro modelo, só a janela. Com `campos` (contexto.memoria_ferramentas),
 * a linha `ai` que tem `resumo_ferramentas` volta como chamada + resultado de ferramenta antes do texto; a janela
 * conta linhas, então a chamada nunca fica sem o resultado.
 */
export function historicoDaMemoria(linhas: { message: LinhaMemoria | string }[], janela = JANELA_MEMORIA, campos?: CamposMemoria): MsgModelo[] {
  const validas: LinhaMemoria[] = []
  for (const l of linhas) {
    let m = l.message
    if (typeof m === 'string') { try { m = JSON.parse(m) } catch { continue } }
    const t = m as LinhaMemoria | null
    if (t?.type === 'human' || t?.type === 'ai') validas.push(t)
  }
  const msgs: MsgModelo[] = []
  validas.slice(-janela * 2).forEach((t, i) => {
    if (t.type === 'human') { msgs.push({ role: 'user', content: String(t.content ?? '') }); return }
    const resumo = campos ? resumoGuardado(t.resumo_ferramentas, campos) : []
    if (resumo.length) {
      const id = (j: number) => `memoria_${i}_${j}`
      msgs.push({ role: 'assistant', content: null, tool_calls: resumo.map((r, j) => ({ id: id(j), nome: r.nome, args: '{}' })) })
      resumo.forEach((r, j) => msgs.push({ role: 'tool', tool_call_id: id(j), nome: r.nome, content: JSON.stringify(r.resultado) }))
    }
    msgs.push({ role: 'assistant', content: String(t.content ?? '') })
  })
  return msgs
}

// ── resultado de ferramenta na memória ───────────────────────────────────────
// Sem isto, a rodada seguinte não sabe o que a ferramenta devolveu (a Larissa buscava a aluna a cada mensagem,
// 09/11/2026). contexto.memoria_ferramentas = { buscar_aluna: ['encontrada', 'acesso_vence'] }: a linha `ai` leva
// `resumo_ferramentas` só com esses campos (valor curto, nunca CPF). A tabela segue com 2 linhas por rodada, e
// quem lê `type` e `content` (extrator, 0066, 0068) não vê diferença. Sem a lista, nada muda.

/** por ferramenta, os campos do resultado que ficam na memória */
export type CamposMemoria = Record<string, string[]>
export type ResumoFerramenta = { nome: string; resultado: Record<string, string | number | boolean> }

const VALOR_MAX = 80

/** só os campos da lista, com valor simples; `cpf` nunca, e CPF dentro do valor vira [cpf] */
function soOsCampos(r: unknown, lista: string[]): ResumoFerramenta['resultado'] {
  const fica: ResumoFerramenta['resultado'] = {}
  if (!r || typeof r !== 'object' || Array.isArray(r)) return fica
  for (const k of lista) {
    if (k.toLowerCase() === 'cpf') continue
    const v = (r as Record<string, unknown>)[k]
    if (typeof v === 'boolean') fica[k] = v
    else if (typeof v === 'number' && Number.isFinite(v) && !cpfValido(String(v))) fica[k] = v
    else if (typeof v === 'string') fica[k] = mascararCpf(v).slice(0, VALOR_MAX)
  }
  return fica
}

/** dos passos que deram certo, o que fica guardado: só as ferramentas e os campos de `campos` */
export function resumoDasFerramentas(passos: Passo[], campos: CamposMemoria | undefined): ResumoFerramenta[] {
  if (!campos) return []
  const out: ResumoFerramenta[] = []
  for (const p of passos) {
    const lista = campos[p.nome]
    if (!p.ok || !lista?.length) continue
    let r: unknown
    try { r = JSON.parse(p.resultado) } catch { continue }
    const resultado = soOsCampos(r, lista)
    if (Object.keys(resultado).length) out.push({ nome: p.nome, resultado })
  }
  return out
}

/** o que veio da tabela passa de novo pelo filtro: ferramenta ou campo que saiu da lista não volta */
function resumoGuardado(x: unknown, campos: CamposMemoria): ResumoFerramenta[] {
  if (!Array.isArray(x)) return []
  const out: ResumoFerramenta[] = []
  for (const item of x as { nome?: unknown; resultado?: unknown }[]) {
    const lista = typeof item?.nome === 'string' ? campos[item.nome] : undefined
    if (!lista?.length) continue
    const resultado = soOsCampos(item.resultado, lista)
    if (Object.keys(resultado).length) out.push({ nome: item.nome as string, resultado })
  }
  return out
}

// ── CPF fora do que fica guardado ────────────────────────────────────────────
// Cliente cuja ferramenta recebe CPF (parâmetro `cpf`, ex.: buscar_aluna da Larissa) ou com
// `contexto.mascarar_cpf`: o CPF serve à rodada, mas não fica na memória nem em motor_execucoes.
// Sem nenhum dos dois, nada muda (os outros clientes gravam igual a antes).

const CPF_SOLTO = /(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}(?!\d)/g

/** os dígitos verificadores batem (e não são 11 iguais) */
export function cpfValido(t: string): boolean {
  const d = String(t ?? '').replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

/**
 * Troca por [cpf]: todo CPF válido no texto (11 dígitos, com ou sem pontuação; telefone de 11 dígitos só
 * se por acaso tiver dígito verificador de CPF) e, nos argumentos JSON de ferramenta, o valor de `cpf`
 * inteiro (mesmo inválido ou digitado errado).
 */
export function mascararCpf(t: string): string {
  let s = String(t ?? '')
  if (/"cpf"\s*:/i.test(s)) {
    try {
      const o = JSON.parse(s)
      if (o && typeof o === 'object' && !Array.isArray(o)) {
        for (const k of Object.keys(o)) if (k.toLowerCase() === 'cpf') o[k] = '[cpf]'
        s = JSON.stringify(o)
      }
    } catch { s = s.replace(/("cpf"\s*:\s*)("(?:[^"\\]|\\.)*"|[\d.]+)/gi, '$1"[cpf]"') }
  }
  return s.replace(CPF_SOLTO, m => (cpfValido(m) ? '[cpf]' : m))
}

/** a versão pede a máscara: `contexto.mascarar_cpf` ou alguma ferramenta com parâmetro `cpf` */
export function pedeMascaraCpf(v: { contexto?: { mascarar_cpf?: boolean }; ferramentas?: { parameters?: unknown }[] } | null | undefined): boolean {
  if (!v) return false
  if (v.contexto?.mascarar_cpf === true) return true
  return (v.ferramentas ?? []).some(f => {
    const props = (f.parameters as { properties?: Record<string, unknown> } | undefined)?.properties
    return !!props && Object.keys(props).some(k => k.toLowerCase() === 'cpf')
  })
}

/** o par que a rodada grava: a entrada inteira (com memória, datas e regras) e a resposta; `resumo` (resumoDasFerramentas) vai na linha `ai` */
export function linhasDaRodada(entrada: string, saida: string, resumo: ResumoFerramenta[] = []): LinhaMemoria[] {
  return [
    { type: 'human', content: entrada, additional_kwargs: {}, response_metadata: {} },
    { type: 'ai', content: saida, tool_calls: [], additional_kwargs: {}, response_metadata: {}, invalid_tool_calls: [], ...(resumo.length ? { resumo_ferramentas: resumo } : {}) },
  ]
}
