// O que muda quando a caixa é a da API oficial da Meta (coexistência com o app do celular da loja).
//  - assinatura: na Uazapi o nome "Atendente Amanda" é posto pela integração; na Meta ninguém assina, então a
//    primeira linha de cada bolha de texto é `*Amanda*` (o mesmo jeito da aba Conversas, que escreve `*Thaís*`);
//  - janela de 24 h: fora dela a Meta só aceita modelo aprovado. A Amanda só responde quem acabou de escrever,
//    então a janela está aberta; mas o resgate e a resposta que demora conferem o `can_reply` do Chatwoot;
//  - eco do celular: o que a equipe manda pelo app chega como saída com `content_attributes.external_echo`.
import type { Json } from './rodar.ts'
import type { Config, CorpoWebhook } from './tipos.ts'

export const ehMeta = (cfg: Config, inbox: number | undefined | null) => inbox != null && cfg.caixasMeta.includes(Number(inbox))

/** a bolha de texto como sai na caixa: com a assinatura na Meta, sem ela na Uazapi */
export function assinar(cfg: Config, inbox: number, texto: string): string {
  if (!ehMeta(cfg, inbox) || !cfg.assinatura) return texto
  if (texto.startsWith(cfg.assinatura + '\n')) return texto
  return `${cfg.assinatura}\n${texto}`
}

/** a conversa ainda aceita mensagem livre? (na Uazapi sempre; na Meta, o can_reply do Chatwoot. Sem conseguir ler, fechada) */
export function janelaAberta(cfg: Config, inbox: number, conversa: Json | null): boolean {
  if (!ehMeta(cfg, inbox)) return true
  if (!conversa) return false
  return (conversa as { can_reply?: boolean }).can_reply !== false
}

/**
 * "code_equipe_celular | etiqueta" com a coexistência: mensagem da equipe pelo celular = a equipe assumiu, põe a
 * etiqueta `humano` e tira as de espera. Na Uazapi o celular chega com `source_id` e sem `autor`; na Meta, com
 * `content_attributes.external_echo`. A Amanda (usuarioIa) e o que sai com `autor` (dash, CRM, disparo) não contam.
 * Devolve as etiquetas novas, ou null quando não é caso de pausar.
 */
export function pausaNoCelular(cfg: Config, b: CorpoWebhook): { conta: number; conversa: number; etiquetas: string[] } | null {
  if (!cfg.pausaNoCelular) return null
  if (b.message_type !== 'outgoing' || b.private === true) return null
  const attrs = (b.content_attributes || {}) as Json
  if (attrs.external_echo !== true && !b.source_id) return null
  if (Number((b.sender || {}).id) === cfg.usuarioIa || attrs.autor) return null
  const conv = b.conversation || {}
  const labels = ((conv.labels || []) as unknown[]).map(String).filter(Boolean)
  if (labels.some((l) => l.toLowerCase() === 'humano')) return null
  const espera = ['aguardando-pedido', 'aguardando-nome', 'aguardando-cortina']
  return {
    conta: Number((b.account || {}).id), conversa: Number(conv.id),
    etiquetas: Array.from(new Set([...labels.filter((l) => espera.indexOf(l.toLowerCase()) === -1), 'humano'])),
  }
}
