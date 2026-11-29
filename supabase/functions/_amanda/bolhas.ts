// Da resposta da Secretaria às bolhas: o nó "Code" vivo (um balão por linha, o bloco do ORÇAMENTO inteiro) e os
// marcadores de mídia que o loop do n8n reconhece em cada balão.
import { rodarNo } from './rodar.ts'

export const EMBOLEI = 'Opa, me embolei aqui rapidinho 😅 Pode repetir sua última mensagem?'

/** "Code": divide em balões; resposta vazia vira o "me embolei" */
export async function dividirEmBolhas(saida: string): Promise<string[]> {
  const itens = await rodarNo('agente::Code', { entrada: [{ message_agent: saida }] })
  return itens.map((i) => String(i.output ?? ''))
}

export type Marcador =
  | { tipo: 'texto'; texto: string }
  /** "if_midia_bando": as duas fotos e o áudio do bandô */
  | { tipo: 'bando' }
  /** "if_midia_instalacao": o áudio da instalação */
  | { tipo: 'instalacao' }
  /** "code_midia_modelo | extrair": foto de referência do modelo (segmento vazio = coringa) */
  | { tipo: 'modelo'; modelo: string | null; tecido: string | null; acabamento: string | null }

/** o que cada balão é, na ordem dos Ifs do loop (bandô, modelo, instalação, texto) */
export function marcador(bolha: string): Marcador {
  const t = (bolha || '').trim()
  if (t === '[MIDIA_BANDO]') return { tipo: 'bando' }
  if (t.startsWith('[MIDIA_MODELO:') && t.endsWith(']')) {
    const partes = t.slice('[MIDIA_MODELO:'.length, -1).split(':').map((s) => s.trim())
    const v = (x: string | undefined) => (x ? x : null)
    return { tipo: 'modelo', modelo: v(partes[0]), tecido: v(partes[1]), acabamento: v(partes[2]) }
  }
  if (t === '[MIDIA_INSTALACAO]') return { tipo: 'instalacao' }
  return { tipo: 'texto', texto: bolha }
}

/** "code_estado | interrompida": o que já saiu e o que faltava, pra próxima rodada saber */
export async function estadoInterrompido(todas: string[], enviadas: string[]): Promise<string> {
  const [r] = await rodarNo('agente::code_estado | interrompida', {
    dados: { Code: todas.map((output) => ({ output })), 'redis_enviadas | ler': { enviadas } },
  })
  return String(r.estado)
}

/** "code_midia_modelo | escolher": a foto mais específica entre as ativas do modelo */
export async function escolherFotoModelo(alvo: { modelo: string | null; tecido: string | null; acabamento: string | null }, linhas: Record<string, unknown>[]): Promise<string> {
  const [r] = await rodarNo('agente::code_midia_modelo | escolher', { entrada: linhas.length ? linhas : [{}], dados: { 'code_midia_modelo | extrair': alvo } })
  return String(r.url || '')
}
