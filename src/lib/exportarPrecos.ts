/**
 * "Baixar tabelas" da Tabela de Preços — Excel (.xlsx) e PDF.
 *
 * Aqui só se lê o banco e se baixa o arquivo. Quais tabelas, os nomes, a
 * coluna de preço final e o visual da marca moram em `precos/documentoPrecos.ts`.
 */
import { supabase } from '@/lib/supabase'
import {
  GRUPOS, TABELAS, grupoDa, montarBlocos, montarEscada, pdfPrecos, planilhaPrecos, type DocPrecos,
} from '@/lib/precos/documentoPrecos'

export { GRUPOS, TABELAS }

type Linhas = Record<string, unknown>[]

/**
 * `filtro` vazio = pacote inteiro; nome de tabela = só ela;
 * "grupo:Ferragens" = todas as tabelas daquela aba da tela.
 */
async function montarDoc(filtro?: string): Promise<DocPrecos> {
  const grupo = filtro?.startsWith('grupo:') ? filtro.slice(6) : null
  const escolhidas = TABELAS.filter(t => !filtro ? true : grupo ? grupoDa(t) === grupo : t.tabela === filtro)

  const lerTabela = async (tabela: string, ordem: string[] = []): Promise<Linhas | null> => {
    let q = supabase.from(tabela).select('*')
    for (const c of ordem) q = q.order(c, { ascending: true })
    const r = await q
    return r.error ? null : (r.data as Linhas)
  }

  const [parametros, ...lidas] = await Promise.all([
    lerTabela('precos_parametros'),
    ...escolhidas.map(async t => {
      if (t.derivada !== 'escada') return lerTabela(t.tabela, t.ordem)
      const [familias, componentes, gravadas] = await Promise.all([
        lerTabela('precos_ferragem_familias', ['familia']),
        lerTabela('precos_ferragem_componentes'),
        lerTabela('precos_ferragem_escada'),
      ])
      return montarEscada(familias ?? [], componentes ?? [], gravadas ?? [])
    }),
  ])
  const dados = Object.fromEntries(escolhidas.map((t, i) => [t.tabela, lidas[i]]))
  const params = (parametros ?? []) as { chave: string; valor: unknown }[]
  const blocos = montarBlocos(escolhidas, dados, params)
  if (!blocos.length) throw vazia(filtro)

  const titulo = grupo ?? (filtro ? blocos[0].titulo : 'Tabela de Preços')
  return { titulo, geradoEm: new Date(), blocos, parametros: params, logoPng: await logo() }
}

/** o "S" da marca (o mesmo ícone do app) para a capa do Excel; sem ele, a capa fica só com o nome */
async function logo(): Promise<Uint8Array | null> {
  try {
    const r = await fetch('/pwa-192.png')
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null
  } catch { return null }
}

/** Mensagem clara quando a tabela existe mas não tem linha nenhuma */
function vazia(filtro?: string) {
  if (filtro?.startsWith('grupo:')) return new Error(`Nenhuma tabela de ${filtro.slice(6)} tem dados — não há o que baixar.`)
  const t = TABELAS.find(x => x.tabela === filtro)
  return new Error(t ? `A tabela "${t.titulo}" está vazia — não há o que baixar.` : 'Não veio nenhuma tabela do banco')
}

/** Vira nome de arquivo: "PV e PH 25mm" → "PV-e-PH-25mm-Sombrear-2026-12-10.pdf" */
function nomeArquivo(doc: DocPrecos, ext: string) {
  const d = doc.geradoEm
  const p = (n: number) => String(n).padStart(2, '0')
  const meio = doc.titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${meio}-Sombrear-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.${ext}`
}

function baixar(conteudo: BlobPart, tipo: string, nome: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** Aba "Como ler" + uma aba por tabela; preço vai como número com formato de real. */
export async function baixarPrecosExcel(filtro?: string) {
  const doc = await montarDoc(filtro)
  const buf = await planilhaPrecos(doc)
  baixar(buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', nomeArquivo(doc, 'xlsx'))
  return doc.blocos.length
}

/** Mesmo conteúdo, para ler e imprimir — capa "Como ler" e uma seção por tabela. */
export async function baixarPrecosPDF(filtro?: string) {
  const doc = await montarDoc(filtro)
  const pdf = await pdfPrecos(doc)
  pdf.save(nomeArquivo(doc, 'pdf'))
  return doc.blocos.length
}
