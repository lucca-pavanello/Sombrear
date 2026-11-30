/**
 * Etiquetas da aba Conversas, sem React nem banco. A etiqueta é a do Chatwoot, na conversa
 * (`conversas_sombrear.etiquetas`); o catálogo `etiquetas_conversas` dá o nome bonito e a cor.
 * Modelo: WhatsApp Business (etiquetar a conversa, filtrar por etiqueta) e o CRM da MIP
 * (`atendimento.ts`: filtro por etiqueta, a mais usada primeiro). Testado em
 * __tests__/conversas-etiquetas.test.ts.
 */

export const CORES = ['cinza', 'vermelho', 'laranja', 'ambar', 'verde', 'azul', 'violeta', 'rosa'] as const
export type Cor = typeof CORES[number]

/** linha de `etiquetas_conversas` (0043) */
export type Etiqueta = { nome: string; rotulo: string; cor: Cor }

/** pílula: fundo claro, borda e texto da cor (fundo cheio só no ponto) */
export const ESTILO_COR: Record<Cor, { pilula: string; ponto: string; nome: string }> = {
  cinza: { pilula: 'border-border bg-muted/60 text-muted-foreground', ponto: 'bg-slate-400', nome: 'Cinza' },
  vermelho: { pilula: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300', ponto: 'bg-rose-500', nome: 'Vermelho' },
  laranja: { pilula: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300', ponto: 'bg-orange-500', nome: 'Laranja' },
  ambar: { pilula: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500', nome: 'Amarelo' },
  verde: { pilula: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500', nome: 'Verde' },
  azul: { pilula: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300', ponto: 'bg-sky-500', nome: 'Azul' },
  violeta: { pilula: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300', ponto: 'bg-violet-500', nome: 'Roxo' },
  rosa: { pilula: 'border-pink-500/30 bg-pink-500/10 text-pink-700 dark:text-pink-300', ponto: 'bg-pink-500', nome: 'Rosa' },
}

/** a etiqueta que pausa a IA: aparece como "Com humano", nunca como etiqueta */
export const HUMANO = 'humano'

/**
 * As que a Amanda põe e tira sozinha a cada resposta (code_crm do n8n, lista NOSSAS). Pôr ou
 * tirar na mão não dura: na próxima mensagem ela regrava. Por isso aparecem, filtram, mas ficam
 * travadas no editor.
 */
export const DA_AMANDA: ReadonlySet<string> = new Set([
  'lead-quente', 'lead-morno', 'lead-frio', 'lead-gelado', 'descarte', 'orcamento-enviado', 'quer-fechar',
])

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** o nome que o Chatwoot aceita: "Falta pagar!" → "falta-pagar"; null se não sobrou nada */
export function nomeDaEtiqueta(rotulo: string): string | null {
  const nome = semAcento(rotulo).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  return nome || null
}

/** rótulo limpo (espaços juntos, até 40); null se vazio */
export function limparRotulo(rotulo: string): string | null {
  const r = rotulo.replace(/\s+/g, ' ').trim().slice(0, 40).trim()
  return r || null
}

/** sem linha no catálogo: "falta-pagar" → "Falta pagar", cinza */
export function etiquetaDe(nome: string, catalogo: ReadonlyMap<string, Etiqueta>): Etiqueta {
  const e = catalogo.get(nome)
  if (e) return e
  const r = nome.replace(/[-_]+/g, ' ').trim()
  return { nome, rotulo: r.charAt(0).toUpperCase() + r.slice(1), cor: 'cinza' }
}

/** as etiquetas que a tela mostra numa conversa: sem a `humano` e sem repetir */
export function etiquetasVisiveis(c: { etiquetas?: readonly string[] | null }): string[] {
  return [...new Set((c.etiquetas ?? []).map(e => e.trim().toLowerCase()).filter(e => e && e !== HUMANO))]
}

/** escolhidas vazio = todas; senão passa quem tem pelo menos uma delas (como no WhatsApp e na MIP) */
export function passaEtiqueta(c: { etiquetas?: readonly string[] | null }, escolhidas: readonly string[]): boolean {
  if (!escolhidas.length) return true
  const dela = etiquetasVisiveis(c)
  return escolhidas.some(e => dela.includes(e))
}

/**
 * As etiquetas para o filtro: as do catálogo (mesmo sem conversa, para a recém-criada aparecer)
 * e as que estão nas conversas, com quantas conversas cada uma tem. Da mais usada para a menos,
 * e pelo rótulo no empate.
 */
export function etiquetasDaLista(
  conversas: readonly { etiquetas?: readonly string[] | null }[],
  catalogo: ReadonlyMap<string, Etiqueta>,
): (Etiqueta & { n: number })[] {
  const n = new Map<string, number>()
  for (const nome of catalogo.keys()) n.set(nome, 0)
  for (const c of conversas) for (const e of etiquetasVisiveis(c)) n.set(e, (n.get(e) ?? 0) + 1)
  return [...n.entries()]
    .map(([nome, q]) => ({ ...etiquetaDe(nome, catalogo), n: q }))
    .sort((a, b) => b.n - a.n || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
}

/** a lista que vai pro Chatwoot ao pôr ou tirar uma etiqueta; a `humano` e as da Amanda ficam como estão */
export function trocarEtiqueta(atuais: readonly string[], nome: string, por: boolean): string[] {
  const sem = atuais.filter(e => e !== nome)
  return por ? [...sem, nome] : sem
}

/** por que a etiqueta nova não pode ser criada; null = pode */
export function recusaDaNova(rotulo: string, catalogo: ReadonlyMap<string, Etiqueta>): string | null {
  const r = limparRotulo(rotulo)
  if (!r) return 'Escreva o nome da etiqueta.'
  const nome = nomeDaEtiqueta(r)
  if (!nome) return 'Use pelo menos uma letra ou número.'
  if (nome === HUMANO) return '"Humano" é a etiqueta que pausa a IA. Escolha outro nome.'
  if (DA_AMANDA.has(nome)) return 'Essa etiqueta é da Amanda: ela já põe sozinha.'
  if (catalogo.has(nome)) return `Já existe: ${catalogo.get(nome)!.rotulo}.`
  return null
}
