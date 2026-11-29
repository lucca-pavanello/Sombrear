// Apoio dos testes da Amanda em código: ler a foto do n8n, avaliar a expressão de um nó vivo (pra comparar com o
// porte) e montar portas falsas que registram tudo (nenhuma rede).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Portas, Arquivo, ModoAmanda, Config } from '../../../../supabase/functions/_amanda/tipos'
import type { Json } from '../../../../supabase/functions/_amanda/rodar'
import { cifrao, dataParada } from '../../../../supabase/functions/_amanda/rodar'
import type { Modelo, Rodada } from '../../../../supabase/functions/_motor/modelo'

export const RAIZ = resolve(__dirname, '..', '..', '..', '..')
type No = { name: string; type: string; parameters: Record<string, any> }
const cache: Record<string, { nodes: No[] }> = {}
export function foto(w: string) {
  if (!cache[w]) cache[w] = JSON.parse(readFileSync(resolve(RAIZ, 'amanda', 'n8n-vivo', w + '.json'), 'utf8'))
  return cache[w]
}
export function no(nome: string, w = 'agente'): No {
  const n = foto(w).nodes.find((x) => x.name === nome)
  if (!n) throw new Error(`nó fora da foto: ${nome}`)
  return n
}
export const setDoNo = (nome: string, campo: string, w = 'agente') =>
  String(no(nome, w).parameters.assignments.assignments.find((a: any) => a.name === campo).value)

/** avalia `={{ ... }}` como o n8n (expressão sozinha devolve o valor cru; texto com várias vira string) */
export function avaliar(expr: string, o: { json?: any; dados?: Record<string, any>; agora?: Date } = {}): any {
  const D = o.agora ? dataParada(o.agora) : Date
  const um = (corpo: string) => new Function('$', '$json', 'Date', 'return (' + corpo + ')')(cifrao(o.dados ?? {}), o.json ?? {}, D)
  const t = expr.replace(/^=/, '')
  const so = t.match(/^\{\{([\s\S]*)\}\}\s*$/)
  if (so && !so[1].includes('}}')) return um(so[1])
  return t.split(/\{\{([\s\S]*?)\}\}/).map((p, i) => (i % 2 ? String(um(p)) : p)).join('')
}

export const CFG: Config = {
  caixas: [5, 40], caixasMeta: [40], autor: 'stella_ia', usuarioIa: 5, assinatura: '*Amanda*', pausaNoCelular: true,
  esperas: { juncao: 25, entreBolhas: 4, antiCorrida: 4 }, chatwootPainel: 'https://chat.exemplo',
}

/** corpo de webhook do Chatwoot (message_created) com o telefone de teste */
export function corpo(extra: Record<string, any> = {}): Record<string, any> {
  const { conversation, ...resto } = extra
  return {
    event: 'message_created', id: Math.floor(Math.random() * 1e9), message_type: 'incoming', content: 'oi', private: false,
    account: { id: 1 }, sender: { id: 77, name: 'Maria Teste', phone_number: '+5511900000000' },
    conversation: { id: 900, inbox_id: 5, labels: [], messages: [{}], timestamp: 1, ...(conversation ?? {}) },
    attachments: [], content_attributes: {}, ...resto,
  }
}

/** modelo falso: devolve as rodadas da fila, em ordem */
export function modeloFalso(fila: Rodada[]): Modelo & { chamadas: any[] } {
  const chamadas: any[] = []
  return {
    nome: 'falso', chamadas,
    async rodada(o) { chamadas.push(o); return fila.shift() ?? { texto: '', chamadas: [], uso: { entrada: 0, saida: 0 } } },
  }
}
export const texto = (t: string): Rodada => ({ texto: t, chamadas: [], uso: { entrada: 1, saida: 1 } })

export type Registro = {
  textos: { conversa: number; texto: string; atributos: Json }[]; arquivos: string[]; etiquetas: string[][]
  grupo: string[]; alertas: string[]; memoria: any[]; leadsCriados: Json[]; updates: { filtro: string; campos: Json }[]
  execucoes: Record<string, any>; estado: Map<string, { valor: unknown; em: string }>; inseridos: { tabela: string; linha: Json }[]
  completar: Json[]; segueVivo: any[]
}

export function portasFalsas(o: {
  modo?: ModoAmanda; modelo?: Modelo; lead?: Json | null; tabelas?: Record<string, Json[]>; iaResponde?: string
  conversa?: Json | null; pendenteDepois?: number; completar?: (c: Json) => Json | null; memoria?: any[]; agora?: Date
} = {}): Portas & { r: Registro } {
  const r: Registro = { textos: [], arquivos: [], etiquetas: [], grupo: [], alertas: [], memoria: o.memoria ?? [], leadsCriados: [], updates: [], execucoes: {}, estado: new Map(), inseridos: [], completar: [], segueVivo: [] }
  const fila: { id: number; telefone: string; conteudo: string; mensagemId: string; consumida?: string }[] = []
  let seq = 0, enviosAteInterromper = o.pendenteDepois ?? Infinity
  const travas = new Map<string, string>()
  const arq = (nome: string): Arquivo => ({ bytes: new Uint8Array([1, 2, 3]), mime: 'application/octet-stream', nome })
  const p: Portas & { r: Registro } = {
    r,
    agora: () => o.agora ?? new Date('2026-11-28T15:00:00Z'),
    esperar: async () => {},
    novoId: () => 'exec-' + (++seq),
    chatwoot: {
      mensagens: async () => [],
      conversa: async () => (o.conversa === undefined ? { can_reply: true } : o.conversa),
      enviarTexto: async (_c, conversa, t, atributos) => {
        r.textos.push({ conversa, texto: t, atributos })
        if (--enviosAteInterromper === 0) fila.push({ id: 999, telefone: '5511900000000', conteudo: 'nova', mensagemId: 'nova' })
      },
      enviarArquivo: async (_c, _v, a) => { r.arquivos.push(a.nome) },
      etiquetar: async (_c, _v, e) => { r.etiquetas.push(e); return true },
      lerEtiquetas: async () => ({ payload: [] }),
      gravarEtiquetas: async (_u, e) => { r.etiquetas.push(e); return true },
      atualizarContato: async () => true,
      nota: async () => {},
      baixar: async (url) => arq(url.split('/').pop() ?? 'x'),
    },
    banco: {
      modo: async () => o.modo ?? 'ativo',
      iaResponde: async () => o.iaResponde ?? '1',
      lead: async () => (o.lead === undefined ? null : o.lead),
      criarLead: async (c) => { r.leadsCriados.push(c) },
      reativarHistorico: async () => {},
      crmSegueVivo: async (v) => { r.segueVivo.push(v) },
      atualizarLead: async (filtro, campos) => { r.updates.push({ filtro, campos }) },
      tabela: async (nome) => o.tabelas?.[nome.split('?')[0]] ?? [],
      inserir: async (tabela, linha) => { r.inseridos.push({ tabela, linha }); return linha },
      memoria: { ler: async () => r.memoria.map((message) => ({ message })), gravar: async (_s, linhas) => { r.memoria.push(...linhas) } },
      entrada: {
        empilhar: async (m) => {
          if (fila.some((x) => x.mensagemId === m.mensagemId)) return null
          const id = fila.length + 1
          fila.push({ id, ...m })
          return id
        },
        ultimaPendente: async (t) => fila.filter((x) => x.telefone === t && !x.consumida).map((x) => x.id).pop() ?? null,
        temPendente: async (t) => fila.some((x) => x.telefone === t && !x.consumida),
        consumir: async (t, ate, exec) => fila.filter((x) => x.telefone === t && !x.consumida && x.id <= ate).map((x) => { x.consumida = exec; return x.conteudo }),
      },
      trava: {
        pegar: async (t, dono) => { if (travas.has(t) && travas.get(t) !== dono) return false; travas.set(t, dono); return true },
        soltar: async (t, dono) => { if (travas.get(t) === dono) travas.delete(t) },
      },
      estado: {
        ler: async (k) => r.estado.get(k) ?? null,
        gravar: async (k, valor) => { r.estado.set(k, { valor: JSON.parse(JSON.stringify(valor)), em: (o.agora ?? new Date('2026-11-28T15:00:00Z')).toISOString() }) },
        apagar: async (k) => { r.estado.delete(k) },
      },
      execucao: {
        abrir: async (e) => { r.execucoes[e.id] = { ...e } },
        fechar: async (id, x) => { r.execucoes[id] = { ...r.execucoes[id], ...x } },
      },
      aviso: async () => {},
    },
    modelo: o.modelo ?? modeloFalso([]),
    completar: async (c) => { r.completar.push(c); return o.completar ? o.completar(c) : { choices: [{ message: { content: 'lido' } }] } },
    transcrever: async () => 'áudio transcrito',
    avisos: { grupo: async (t) => { r.grupo.push(t); return true }, alerta: async (t) => { r.alertas.push(t); return true } },
    catalogo: async () => 'Rolô Blackout',
    midiaFixa: async (nome) => arq(nome),
  }
  return p
}
