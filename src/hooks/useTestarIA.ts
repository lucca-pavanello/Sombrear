/**
 * Testar IA: a fala com a edge function `amanda-teste` e as correções em uso.
 * A tela não lê nem escreve tabela nenhuma direto: tudo passa pela function.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

const ERRO_PADRAO = 'Não deu certo agora. Tente de novo.'

/** chama a function e devolve o corpo; a frase do erro vem do servidor, já em português */
export async function chamarTeste<T extends Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('amanda-teste', { body })
  if (error) {
    let frase = ERRO_PADRAO
    try {
      const corpo = await (error as { context?: Response }).context?.json()
      if (typeof corpo?.erro === 'string') frase = corpo.erro
    } catch { /* resposta sem JSON: fica a frase padrão */ }
    throw new Error(frase)
  }
  if (!data || data.ok === false) throw new Error(typeof data?.erro === 'string' ? data.erro : ERRO_PADRAO)
  return data as T
}

export type Correcao = { id: number; comentario: string; resposta: string; autor: string; criado_em: string }
export type InfoTeste = { correcoes: Correcao[]; versao?: string; modelo?: string; chave_do_agente?: boolean; admin?: boolean }

export const CHAVE_CORRECOES = ['testar-ia', 'correcoes'] as const

/** as correções que a Amanda de teste já segue, e de que cópia do prompt ela responde */
export function useCorrecoes() {
  return useQuery({
    queryKey: CHAVE_CORRECOES,
    queryFn: async () => {
      const r = await chamarTeste<InfoTeste & Record<string, unknown>>({ acao: 'correcoes' })
      return { ...r, correcoes: Array.isArray(r.correcoes) ? r.correcoes : [] } as InfoTeste
    },
    staleTime: 60_000,
  })
}

/** tira uma correção do teste (`tirar_correcao`) ou marca que já foi pro prompt de verdade (`incorporar`, só admin) */
export function useResolverCorrecao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; acao: 'tirar_correcao' | 'incorporar' }) => chamarTeste({ acao: v.acao, id: v.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_CORRECOES }),
  })
}
