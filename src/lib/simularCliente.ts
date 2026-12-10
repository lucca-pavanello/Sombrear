/**
 * O que o navegador precisa para falar com a edge function `simular` — usado
 * pelo Preço na hora (TabSimulador) e pelo total ao vivo do orçamento completo.
 */

export interface Opcoes {
  tecidos: string[]
  artigosPV: string[]
  artigosPH: string[]
  ph50: { valor: string; label: string }[]
  componentes?: { value: string; label: string }[]
}

export interface Resultado {
  total4x: number
  totalAvista: number
  vendaProduto: number
  vendaAcabamento: number
  instalacao: number | 'sob_consulta' | null
  emPromocao: boolean
  descontoPct: number | null
  observacoes: string[]
  custoProduto?: number
  custoAcabamento?: number
  erro?: string
}

/** Roda no máximo `max` tarefas ao mesmo tempo; o resto espera a vez.
    Cada cálculo faz ~13 consultas no banco — 15 de uma vez derrubam o servidor. */
export function criarFila(max: number) {
  let ativos = 0
  const espera: (() => void)[] = []
  return async (tarefa: () => Promise<void>) => {
    if (ativos >= max) await new Promise<void>(r => espera.push(r))
    ativos++
    try { await tarefa() } finally { ativos--; espera.shift()?.() }
  }
}
