// "Switch3" e os ramos de mídia: o texto que entra na rajada para cada tipo de mensagem. Os prompts de leitura
// (imagem, PDF, vídeo) são os dos nós "http_* | analisar" (vivo/textos.ts); os textos de "não consegui abrir"
// são os dos nós set* (o teste confere cada um contra a expressão viva).
import { TEXTOS } from './vivo/textos.ts'
import { rodarNo, type Json } from './rodar.ts'
import type { Arquivo, CorpoWebhook, Portas } from './tipos.ts'
import type { Si4 } from './turno.ts'

/** inline_data aceita ~20 MB de requisição e o base64 infla ~33%: acima de 7 MB nem tenta (code_doc_b64 / code_video_b64) */
export const LIMITE_BYTES = 7 * 1024 * 1024

export type Rota = 'audioTranscrito' | 'texto' | 'imagem' | 'figurinha' | 'video' | 'extra'

/** "Switch3": a primeira regra que bate */
export function rota(si4: Si4): Rota {
  if (si4.media === 'audio') return 'audioTranscrito'
  if (typeof si4.conversa === 'string' && si4.conversa !== '' && String(si4.media || '') === '') return 'texto'
  if (si4.media === 'image') return 'imagem'
  if (si4.media === 'file') return 'figurinha'
  if (si4.media === 'video') return 'video'
  return 'extra'
}

// ── textos dos nós set* (iguais às expressões vivas) ─────────────────────────
export const textoAudio = (transcricao: string | undefined | null) =>
  transcricao || '[o cliente mandou um áudio, mas a transcrição falhou — peça, com jeito, para ele escrever ou mandar de novo]'
export function textoImagem(descricao: string | undefined | null, legenda: string): string {
  const desc = descricao || '[cliente enviou uma figurinha/reação não-textual — siga a conversa com naturalidade, sem ignorar]'
  const leg = String(legenda || '').trim()
  return leg ? desc + '\n\nLEGENDA QUE O CLIENTE ESCREVEU JUNTO COM A FOTO: "' + leg + '"' : desc
}
export const textoDoc = (texto: string | undefined | null) => (texto && String(texto).trim())
  ? String(texto).trim() + ' [use esse conteudo com naturalidade na conversa; se for orcamento de concorrente, NAO critique a outra loja e NAO copie o preco dela — defenda o nosso valor]'
  : '[o cliente enviou um arquivo que nao consegui abrir aqui. Agradeca, diga com naturalidade que uma FOTO ou as medidas escritas resolvem mais rapido e peca isso — sem falar em erro, sistema ou IA]'
export const TEXTO_DOC_GRANDE = '[o cliente enviou um arquivo grande demais para abrir aqui. Agradeca e peca as medidas escritas ou uma FOTO do vao, com naturalidade — sem falar em erro, tamanho de arquivo, sistema ou IA]'
export const textoDocOutro = (ext: string | undefined | null) =>
  '[o cliente enviou um arquivo .' + (ext || 'desconhecido') + ' que nao abre por aqui. Agradeca, peca para reenviar em PDF ou mandar uma FOTO / as medidas escritas — com naturalidade, sem falar em erro, formato de arquivo, sistema ou IA]'
export function textoVideo(texto: string | undefined | null, legenda: string): string {
  const desc = (texto && String(texto).trim()) ? String(texto).trim()
    : '[o cliente enviou um video que nao consegui abrir aqui. Agradeca o video, diga com naturalidade que uma FOTO do vao ajuda mais e peca a foto — sem falar em erro, sistema ou IA]'
  const leg = String(legenda || '').trim()
  return leg ? desc + '\n\nLEGENDA QUE O CLIENTE ESCREVEU JUNTO COM O VIDEO: "' + leg + '"' : desc
}
export const TEXTO_VIDEO_GRANDE = '[o cliente enviou um video longo/pesado demais para abrir aqui. Agradeca o video, comente que pelo video da pra ter uma ideia mas que uma FOTO do vao ajuda a fechar a medida, e peca uma foto — com naturalidade, sem falar em erro, tamanho de arquivo, sistema ou IA]'
export function textoOutro(conversa: string): string {
  const t = String(conversa || '').trim()
  return '[o cliente enviou um conteúdo que não consigo abrir por aqui (localização, contato ou outro tipo de anexo)' + (t ? ' com o texto: "' + t + '"' : '') + '. Responda com naturalidade, sem citar erro, e peça em texto o que ele quis mandar (ex.: endereço escrito).]'
}

/** base64 sem Buffer (roda no Deno e no Node) */
export function paraBase64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

/** troca os marcadores <MIME>/<B64> do corpo vivo pelo arquivo */
export function corpoComArquivo(modelo: unknown, mime: string, b64: string): Json {
  const troca = (v: unknown): unknown => typeof v === 'string' ? v.split('<MIME>').join(mime).split('<B64>').join(b64)
    : Array.isArray(v) ? v.map(troca) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, troca(x)])) : v
  return troca(modelo) as Json
}
/** "code_img | output" / "code_doc | texto" / "code_video | texto": choices[0].message.content */
export function textoDaLeitura(j: Json | null): string {
  try { return String((j as any).choices[0].message.content || '').trim() } catch { return '' }
}

async function ler(p: Portas, modelo: unknown, a: Arquivo, mime: string): Promise<string> {
  return textoDaLeitura(await p.completar(corpoComArquivo(modelo, mime, paraBase64(a.bytes))).catch(() => null))
}

/** o texto que a mensagem vira na rajada (o "msg" do Merge2) */
export async function textoDaMensagem(si4: Si4, body: CorpoWebhook, p: Portas): Promise<string> {
  switch (rota(si4)) {
    case 'audioTranscrito': {
      const a = si4.urlMedia ? await p.chatwoot.baixar(si4.urlMedia) : null
      return textoAudio(a ? await p.transcrever(a).catch(() => '') : '')
    }
    case 'texto': {
      // "code_catalogo | detectar_id" → "http_uazapi | catalogo_info" → "code_catalogo | montar_msg" → "setarTexto1"
      const [d] = await rodarNo('agente::code_catalogo | detectar_id', { dados: { setarInfo4: { msg: si4 as unknown as Json } } })
      if (!d.catalogId) return si4.conversa
      const nome = await p.catalogo(String(d.catalogId)).catch(() => null)
      const [m] = await rodarNo('agente::code_catalogo | montar_msg', { entrada: [nome ? { response: { name: nome } } : {}], dados: { 'code_catalogo | detectar_id': d } })
      return String(m.msgFinal || si4.conversa)
    }
    case 'imagem': {
      const a = si4.urlMedia ? await p.chatwoot.baixar(si4.urlMedia) : null
      const desc = a ? await ler(p, TEXTOS.midia.imagem, a, a.mime || 'image/jpeg') : ''
      return textoImagem(desc, si4.conversa)
    }
    case 'figurinha': {
      // "code_tipo_arquivo": com a Uazapi a figurinha chega como imagem; "file" é documento
      const [t] = await rodarNo('agente::code_tipo_arquivo', { dados: { Webhook3: { body } } })
      if (t.ehPdf !== true) return textoDocOutro(String(t.ext || ''))
      const a = si4.urlMedia ? await p.chatwoot.baixar(si4.urlMedia) : null
      if (!a || a.bytes.length === 0 || a.bytes.length > LIMITE_BYTES) return TEXTO_DOC_GRANDE
      return textoDoc(await ler(p, TEXTOS.midia.documento, a, 'application/pdf'))
    }
    case 'video': {
      const a = si4.urlMedia ? await p.chatwoot.baixar(si4.urlMedia) : null
      if (!a || a.bytes.length === 0 || a.bytes.length > LIMITE_BYTES) return TEXTO_VIDEO_GRANDE
      return textoVideo(await ler(p, TEXTOS.midia.video, a, a.mime || 'video/mp4'), si4.conversa)
    }
    default:
      return textoOutro(si4.conversa)
  }
}
