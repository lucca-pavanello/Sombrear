/**
 * Cortina dentro do orçamento completo: do que a pessoa preencheu até as linhas
 * que entram em `orcamentos`.
 *
 * A conta é do motor (`./cortina`), sem nada novo aqui. Este arquivo só decide
 * como o resultado vira linha: uma por medida, com o valor em até 4x (o mesmo
 * "Valor:" do texto que a loja manda). O acréscimo do parcelado entra UMA vez
 * sobre a soma, como no motor; o rateio só reparte esse total entre as linhas
 * para a soma delas bater no centavo.
 *
 * Roda no navegador (total ao vivo) e na edge function `simular` (gravação):
 * o que a tela mostra e o que o banco recebe saem do mesmo código.
 */
import {
  calcularAmbientesCortina, type AmbienteCortina, type CortinaConfig, type DadosCortina,
  type MedidaCortina, type ModeloCortina, type SuporteCortina,
} from './cortina.ts'
import { ratear } from './rateio.ts'

const ROTULO_MODELO: Record<ModeloCortina, string> = { wave: 'Wave', pregas: 'Pregas', franzida: 'Franzida' }
const ROTULO_SUPORTE: Record<SuporteCortina, string> = {
  trilho_simples: 'Trilho simples', trilho_duplo: 'Trilho duplo',
  varao_simples: 'Varão simples', varao_duplo: 'Varão duplo',
}
const numBR = (v: string) => {
  const n = parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`

export interface ItemCortinaPedido {
  ambienteId: number
  ambiente: string
  /** "Cortina Wave 3,00×2,60" — a linha do resumo */
  descricao: string
  /** "Cortina Wave" — é o que aparece na coluna Modelo */
  modelo: string
  tecido: string
  suporte: string
  /** forro, franzido e colocação em uma linha; "Sem" quando não há nenhum */
  acabamentos: string
  largura: number
  altura: number
  quantidade: number
  /** valor em até 4x desta linha, já com a parte dela no acréscimo do pedido */
  valor: number
  /** a parte desta linha no total à vista — só para a tela; o banco guarda o valor em 4x */
  avista: number
  /** a conta aberta, para quem for conferir */
  observacoes: string
}

export interface CortinasDoPedido {
  itens: ItemCortinaPedido[]
  /** medida preenchida que o motor recusou — com erro, nada é gravado */
  erros: string[]
  /** as mesmas recusas, medida a medida, para a tela dizer onde está o problema */
  recusadas: { ambienteId: number; descricao: string; erro: string }[]
  parcelado: number
  avista: number
}

export function montarItensCortina(ambientes: AmbienteCortina[], dados: DadosCortina): CortinasDoPedido {
  const r = calcularAmbientesCortina(ambientes, dados)
  const pesos = r.ok.map(i => i.resultado.subtotalPreciso)
  const valores = ratear(r.parcelado, pesos)
  const avista = ratear(r.avista, pesos)
  const ambienteDe = (c: CortinaConfig) => ambientes.find(a => a.cortinas.includes(c))?.id ?? 0
  const descrever = (c: CortinaConfig, m: MedidaCortina) =>
    `Cortina ${ROTULO_MODELO[c.modelo] ?? 'Wave'} ${m.largura.replace('.', ',')}×${m.altura.replace('.', ',')}`
  const itens = r.ok.map((i, k): ItemCortinaPedido => {
    const c = i.cortina
    const acabamentos = [
      c.forro ? `Forro ${c.forro}` : null,
      c.franzido ? `Franzido atrás${c.franzidoTecido ? ` (${c.franzidoTecido})` : ''}` : null,
      c.incluirColocacao ? 'Com colocação' : null,
    ].filter(Boolean).join(' · ')
    return {
      ambienteId: ambienteDe(c),
      descricao: descrever(c, i.medida),
      ambiente: i.ambiente.trim(),
      modelo: `Cortina ${ROTULO_MODELO[c.modelo] ?? 'Wave'}`,
      tecido: c.tecido,
      suporte: ROTULO_SUPORTE[c.suporte],
      acabamentos: acabamentos || 'Sem',
      largura: numBR(i.medida.largura),
      altura: numBR(i.medida.altura),
      quantidade: i.resultado.quantidade,
      valor: valores[k],
      avista: avista[k],
      observacoes: [
        'Cortina calculada no orçamento completo.',
        ...i.resultado.itens.map(it => `${it.item}: ${it.conta} = ${brl(it.valor)}.`),
        ...i.resultado.observacoes,
      ].join(' '),
    }
  })
  const recusadas = r.itens.flatMap(i => 'erro' in i.resultado
    ? [{ ambienteId: ambienteDe(i.cortina), descricao: descrever(i.cortina, i.medida), erro: i.resultado.erro }]
    : [])
  return { itens, erros: r.erros, recusadas, parcelado: r.parcelado, avista: r.avista }
}

/** as linhas de `orcamentos`, uma por medida de cortina */
export function linhasCortinaParaGravar(itens: ItemCortinaPedido[], ctx: {
  responsavel: string
  cliente: string
  telefone: string | null
  pedidoId: string | null
  userId: string | null
}) {
  return itens.map(i => ({
    responsavel: ctx.responsavel,
    cliente: ctx.cliente,
    telefone: ctx.telefone,
    ambiente: i.ambiente || null,
    modelo: i.modelo,
    tecido: i.tecido,
    largura: i.largura,
    altura: i.altura,
    quantidade: i.quantidade,
    cor_ferragem_motor: i.suporte,
    acabamentos: i.acabamentos,
    valor_venda: i.valor,
    // o motor de cortina só conhece preço de venda: custo, margem e a quebra
    // de custo ficam vazios em vez de receber número inventado
    custo_tecido: null,
    custo_acabamento: null,
    custos_detalhe: null,
    margem: null,
    pedido_id: ctx.pedidoId,
    status: 'CALCULADO',
    fechado: false,
    fonte: 'planilha',
    user_id: ctx.userId,
    observacoes: i.observacoes,
  }))
}
