import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { usePrecosCortinaTecidos, usePrecosCortinaValores } from '@/hooks/usePrecos'
import { criarFila, type Opcoes, type Resultado } from '@/lib/simularCliente'
import { montarItensCortina } from '@/lib/cortinaPedido'
import {
  entradaSimular, medidaFilled, somarResumo,
  type Ambiente, type LinhaResumo, type ResumoAmbiente, type TotaisResumo,
} from '@/lib/orcamentoCompleto'

/**
 * O total do orçamento completo enquanto a pessoa digita.
 *
 * Persiana: uma chamada ao `simular` (ação `calcular`, a do Preço na hora) por
 * medida. O resultado fica guardado pela entrada que o gerou — mexer numa
 * medida recalcula só ela. A chamada espera 500 ms de teclado parado e no
 * máximo 3 rodam juntas (cada uma faz ~13 consultas no banco).
 * Cortina: motor local, o mesmo que a edge function usa na hora de gravar.
 *
 * É estimativa: o valor oficial é o do orçamento gerado.
 */

const ESPERA_MS = 500
const FALHA_DE_REDE = 'Não consegui calcular.'
const numBR = (v: string) => parseFloat(String(v).replace(',', '.')) || 0

export function usePrecoAoVivo(ambientes: Ambiente[]): {
  porAmbiente: ResumoAmbiente[]
  total: TotaisResumo
  calculando: boolean
  erros: string[]
  /** pede de novo as contas que falharam por rede */
  tentarDeNovo: () => void
} {
  const { data: opcoes } = useQuery<Opcoes>({
    queryKey: ['simulador-opcoes'],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('simular', { body: { acao: 'opcoes' } })
      if (error) throw error
      return data as Opcoes
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const { data: tecidosCortina } = usePrecosCortinaTecidos()
  const { data: valoresCortina } = usePrecosCortinaValores()

  /** resultado por entrada serializada; `null` = a chamada falhou (rede), pode repetir */
  const [resultados, setResultados] = useState<Record<string, Resultado | null>>({})
  const resultadosRef = useRef(resultados)
  resultadosRef.current = resultados
  const emVoo = useRef(new Set<string>())
  const fila = useRef(criarFila(3))
  const [tentativa, setTentativa] = useState(0)

  /* o que cada medida de persiana precisa: entrada (com a chave), aviso fixo ou nada */
  const plano = useMemo(() => ambientes.map(a => ({
    a,
    medidas: a.tipo !== 'persiana' ? [] : a.persianas.flatMap(p => p.medidas.map((m, k) => {
      const e = opcoes ? entradaSimular(p, m, k === 0, opcoes) : (medidaFilled(m) && p.modelo && p.tecido ? 'aguardando' as const : null)
      return { p, m, e, chave: e && e !== 'aguardando' && 'entrada' in e ? JSON.stringify(e.entrada) : null }
    })),
  })), [ambientes, opcoes])

  const chaves = useMemo(
    () => [...new Set(plano.flatMap(x => x.medidas.flatMap(i => i.chave ? [i.chave] : [])))],
    [plano])
  const assinatura = chaves.join('\n')

  useEffect(() => {
    const faltam = chaves.filter(c => resultadosRef.current[c] == null && !emVoo.current.has(c))
    if (faltam.length === 0) return
    const t = setTimeout(() => {
      for (const chave of faltam) {
        emVoo.current.add(chave)
        void fila.current(async () => {
          let r: Resultado | null = null
          try {
            const { data, error } = await supabase.functions.invoke('simular', {
              body: { acao: 'calcular', entrada: JSON.parse(chave) },
            })
            if (!error) r = data as Resultado
          } catch { /* fica null: falha de rede */ }
          emVoo.current.delete(chave)
          setResultados(prev => ({ ...prev, [chave]: r }))
        })
      }
    }, ESPERA_MS)
    return () => clearTimeout(t)
    // `assinatura` resume `chaves`; `tentativa` reabre as que falharam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura, tentativa])

  const cortinas = useMemo(() => {
    if (!tecidosCortina?.length || !valoresCortina?.length) return null
    return montarItensCortina(
      ambientes.filter(a => a.tipo === 'cortina').map(a => ({ id: a.id, nome: a.ambiente, cortinas: a.cortinas })),
      { tecidos: tecidosCortina, valores: valoresCortina })
  }, [ambientes, tecidosCortina, valoresCortina])

  const porAmbiente = useMemo<ResumoAmbiente[]>(() => plano.map(({ a, medidas }, idx) => {
    const nome = a.ambiente.trim() || `Ambiente ${idx + 1}`
    if (a.tipo === 'cortina') {
      const preenchidas = a.cortinas.flatMap(c => c.tecido
        ? c.medidas.filter(m => numBR(m.largura) > 0 && numBR(m.altura) > 0) : [])
      const pecas = preenchidas.reduce((s, m) => s + Math.max(1, Math.round(numBR(m.quantidade) || 1)), 0)
      if (!cortinas) {
        return { id: a.id, nome, pecas, linhas: preenchidas.map(m => ({
          descricao: `Cortina ${m.largura}×${m.altura}`, valor: null, avista: null, calculando: true, aviso: null,
        })) }
      }
      return { id: a.id, nome, pecas, linhas: [
        ...cortinas.itens.filter(i => i.ambienteId === a.id).map((i): LinhaResumo => ({
          descricao: i.descricao + (i.quantidade > 1 ? ` ×${i.quantidade}` : ''),
          valor: i.valor, avista: i.avista, calculando: false, aviso: null,
        })),
        ...cortinas.recusadas.filter(i => i.ambienteId === a.id).map((i): LinhaResumo => ({
          descricao: i.descricao, valor: null, avista: null, calculando: false, aviso: i.erro,
        })),
      ] }
    }
    const linhas = medidas.flatMap(({ p, m, e, chave }): LinhaResumo[] => {
      if (!e) return []
      const q = parseInt(m.quantidade) || 1
      const descricao = `${p.modelo} ${p.tecido.trim()} ${m.largura}×${m.altura}${q > 1 ? ` ×${q}` : ''}`
      const vazia = { descricao, valor: null, avista: null, calculando: false, aviso: null }
      if (e === 'aguardando') return [{ ...vazia, calculando: true }]
      if ('semEstimativa' in e) return [{ ...vazia, aviso: e.semEstimativa }]
      const r = chave ? resultados[chave] : undefined
      if (r === undefined) return [{ ...vazia, calculando: true }]
      if (r === null) return [{ ...vazia, aviso: FALHA_DE_REDE, correcao: { tipo: 'repetir' } }]
      if (r.erro) {
        // a recusa da ferragem preta tem saída óbvia: oferecer a branca pronta
        const branca = /pret/i.test(p.cor_ferragem) && /branca/i.test(r.erro)
        return [{ ...vazia, aviso: r.erro, correcao: branca ? { tipo: 'branca', ambienteId: a.id, persianaId: p.id } : undefined }]
      }
      return [{ ...vazia, valor: r.total4x, avista: r.totalAvista }]
    })
    return {
      id: a.id, nome, linhas,
      pecas: medidas.reduce((s, { m, e }) => s + (e ? parseInt(m.quantidade) || 1 : 0), 0),
    }
  }), [plano, resultados, cortinas])

  const total = useMemo(() => somarResumo(porAmbiente), [porAmbiente])
  const erros = useMemo(
    () => [...new Set(porAmbiente.flatMap(a => a.linhas.flatMap(l => l.aviso ? [l.aviso] : [])))],
    [porAmbiente])

  return {
    porAmbiente, total, calculando: total.calculando, erros,
    tentarDeNovo: () => {
      setResultados(prev => Object.fromEntries(Object.entries(prev).filter(([, r]) => r !== null)))
      setTentativa(t => t + 1)
    },
  }
}
