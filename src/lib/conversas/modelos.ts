/**
 * Modelos aprovados da Meta, sem React: a prévia preenchida e os campos iniciais.
 * Formato espelha `supabase/functions/conversas/modelos.ts`. Testado em __tests__/conversas-modelos.test.ts.
 */

export type BotaoModelo = { tipo: 'link' | 'telefone' | 'resposta'; texto: string; destino?: string }

export type ModeloConversa = {
  nome: string
  idioma: string
  categoria: string
  corpo: string
  /** quantos {{n}} o corpo pede (o maior n) */
  variaveis: number
  disponivel: boolean
  motivo?: string
  cabecalho?: string
  rodape?: string
  botoes?: BotaoModelo[]
}

/** o corpo com os {{n}} trocados; o que ainda não foi preenchido fica como {{n}} */
export const preencherModelo = (corpo: string, parametros: string[]) =>
  corpo.replace(/\{\{(\d+)\}\}/g, (todo, n) => parametros[Number(n) - 1]?.trim() || todo)

const primeiroNome = (nome: string | null | undefined) => (nome ?? '').trim().split(/\s+/)[0] ?? ''

/** campos iniciais: o {{1}} é o primeiro nome do contato, o resto vazio */
export const parametrosIniciais = (m: Pick<ModeloConversa, 'variaveis'>, nome: string | null | undefined) =>
  Array.from({ length: m.variaveis }, (_, i) => (i === 0 ? primeiroNome(nome) : ''))

export const nomeLegivel = (nome: string) => {
  const t = nome.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const CATEGORIA: Record<string, { rotulo: string; cobrado: boolean }> = {
  MARKETING: { rotulo: 'Marketing', cobrado: true },
  UTILITY: { rotulo: 'Utilidade', cobrado: false },
  AUTHENTICATION: { rotulo: 'Autenticação', cobrado: false },
}
export const categoriaDe = (c: string) => CATEGORIA[c.toUpperCase()] ?? { rotulo: c || 'Modelo', cobrado: false }
