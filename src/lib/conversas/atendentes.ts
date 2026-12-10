/**
 * Quem atende cada conversa (o "assignee" do Chatwoot), sem React nem banco. A lista de agentes
 * e de quem atende vem da ação `agentes` da function `conversas`; aqui só se lê. Testado em
 * __tests__/conversas-atendentes.test.ts.
 */

/** um agente do Chatwoot (ver `Agente` em supabase/functions/conversas/acoes.ts) */
export type Agente = { id: number; nome: string; email: string | null; membro: boolean }

/** o que a ação `agentes` devolve; `atribuidas` null = não deu para ler quem atende agora */
export type Atendimento = { agentes: Agente[]; atribuidas: Record<string, number> | null }

/** filtro do menu: todas, as de quem está logado, as sem ninguém ou as de um agente */
export type FiltroAtendente = null | 'minhas' | 'ninguem' | number

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** a Amanda é a IA: o usuário dela no Chatwoot se chama "Atendente Amanda" */
export const ehIA = (a: Pick<Agente, 'nome'>) => /\bamanda\b/.test(semAcento(a.nome))

/** "Atendente Amanda" → "Amanda (IA)"; o resto, o primeiro nome sem o "Atendente" da assinatura ("Atendente Stella" → "Stella") */
export function rotuloDoAgente(a: Pick<Agente, 'nome'>): string {
  if (ehIA(a)) return 'Amanda (IA)'
  const nome = a.nome.trim().replace(/^atendente\s+/i, '')
  return nome.split(/\s+/)[0] || a.nome
}

/** o id de quem atende a conversa; null = ninguém (ou não deu para ler) */
export function atendenteDe(conversaId: number, at: Atendimento | undefined): number | null {
  return at?.atribuidas?.[String(conversaId)] ?? null
}

/**
 * O agente do Chatwoot de quem está logado: pelo e-mail; sem e-mail igual, pelo primeiro nome,
 * só se um único agente tiver esse nome (dois "Lucas" = não adivinha).
 */
export function meuAgente(agentes: readonly Agente[], eu: { email?: string | null; nome?: string | null }): Agente | null {
  const email = semAcento(eu.email ?? '')
  if (email) { const a = agentes.find(x => x.email && semAcento(x.email) === email); if (a) return a }
  const primeiro = semAcento(eu.nome ?? '').split(/\s+/)[0]
  if (!primeiro) return null
  const mesmos = agentes.filter(x => !ehIA(x) && semAcento(x.nome).split(/\s+/)[0] === primeiro)
  return mesmos.length === 1 ? mesmos[0] : null
}

/** passa no filtro de atendente; sem saber quem atende (null), só o "todas" passa */
export function passaAtendente(conversaId: number, filtro: FiltroAtendente, at: Atendimento | undefined, eu: number | null): boolean {
  if (filtro === null) return true
  if (!at?.atribuidas) return false
  const quem = atendenteDe(conversaId, at)
  if (filtro === 'ninguem') return quem === null
  if (filtro === 'minhas') return eu !== null && quem === eu
  return quem === filtro
}

/** os que aparecem para escolher: os da caixa, a Amanda primeiro, depois por nome */
export function escolhiveis(agentes: readonly Agente[]): Agente[] {
  return agentes.filter(a => a.membro).sort((a, b) => Number(ehIA(b)) - Number(ehIA(a)) || a.nome.localeCompare(b.nome, 'pt-BR'))
}
