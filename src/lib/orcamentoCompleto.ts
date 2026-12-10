/**
 * Orçamento completo (Calcular): quem grava em `orcamentos` é o n8n
 * (Supervisor, node "Create a row"), uma linha por persiana — as várias
 * medidas de uma persiana viram uma linha só, somadas pelo `persiana_grupo`.
 *
 * Com mais de uma linha, é um pedido só: o dash cria o `pedidos` antes e
 * manda o `pedido_id` no payload, para o n8n gravar em cada linha. Sem isso,
 * `chavePedido` cai no id da linha e um pedido de 4 itens vira 4 orçamentos.
 */

type AmbienteMinimo = { persianas: { medidas: unknown[] }[] }

/** quantas linhas o n8n vai gravar: uma por persiana que tem medida */
export function linhasDoOrcamento(ambientes: AmbienteMinimo[]): number {
  return ambientes.reduce((s, a) => s + a.persianas.filter(p => p.medidas.length > 0).length, 0)
}

/** mesmo critério do Simulador: um item sozinho não precisa de pedido */
export function precisaDePedido(ambientes: AmbienteMinimo[]): boolean {
  return linhasDoOrcamento(ambientes) > 1
}
