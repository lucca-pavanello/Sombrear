import { useMemo, useState } from 'react'
import { Sparkles, RefreshCw, Brain } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { CrmLead } from '@/hooks/useAgenteIA'
import { OBJECOES } from '@/lib/insights/taxonomia'
import { acharProduto, SEM_PRODUTO } from '@/lib/produtos'
import { intervaloAtual, periodoAnterior, dentroDe, variacaoPct, rotuloAnterior } from '@/lib/periodos'
import { segmentado } from '@/components/shared/estilos'
import { cn } from '@/lib/utils'
import { leituraPendente } from '@/lib/insights/equipe'
import { RankingEtiquetas, dataAtividade } from '@/components/agente/RankingEtiquetas'
import InsightsEquipe from '@/components/agente/InsightsEquipe'
import ClassificadorConversas from '@/components/agente/ClassificadorConversas'
import { InfoTooltip } from '@/components/ui/InfoTooltip'

interface Props {
  /** TODOS os leads, não `filtrados` — ver "base própria" abaixo. */
  leads: CrmLead[]
  /** base da aba "Situação" (veredito por conversa): os do recorte + as históricas */
  leadsLeitura: CrmLead[]
  periodo: string
  customFrom?: string
  customTo?: string
  /** id do canal selecionado nos chips, ou 'todas' */
  origemFiltro: string
  /** normaliza a origem do lead igual ao resto da aba */
  idOrigem: (l: CrmLead) => string
  /** leads com venda no Fechamento (conversao.ts): o convertido dos números da equipe */
  compraram: Set<string>
  toast: (type: 'success' | 'error' | 'info', message: string) => void
}

/**
 * "O que a IA leu nas conversas" (cliente, 12/2026: juntou a "Leitura das conversas pela IA"
 * e os "Insights do atendimento" num card só, com abas Situação | Objeções | Por produto).
 * Situação = o veredito por conversa (ClassificadorConversas). Objeções e Por produto =
 * os insights abaixo; a troca IA/equipe fica só em Objeções, que é onde existe dos dois lados.
 *
 * Insights da Amanda — o que trava os clientes, contado em vez de descrito.
 *
 * Antes (até 09/2026) este card mandava 40 conversas pro Gemini e mostrava a prosa que
 * voltava. Comparado com o banco depois que a taxonomia entrou, aquele texto errava a
 * ênfase de forma grosseira: listava "custo extra de instalação" como 2ª objeção mais
 * comum (existia em 1 conversa) e dedicava um parágrafo a "sensibilidade a preço"
 * (preco_alto em 1). O maior tema real — manutenção e limpeza, 12 conversas — aparecia
 * por último. Prosa gerada sobre uma amostra de 40 dá exatamente isso: convicção sem
 * contagem. Agora a IA etiqueta cada conversa (src/lib/insights/taxonomia.ts) e aqui só
 * se conta.
 *
 * BASE PRÓPRIA (de propósito): o resto da aba trabalha com `filtrados`, que exclui
 * `isLeadHistorico` (status 'historico' ou 'novo'). Para o funil isso está certo. Para
 * cá, não: medido em 03/09/2026, esse corte descartaria 14 das 39 objeções detectadas
 * (36%) — incluindo 5 dos 12 casos de manutenção — porque `status_lead='Novo'` é um
 * artefato de dado, não sinal de que a conversa não aconteceu. Então este card filtra
 * por período e canal (igual à aba) mas NÃO aplica o corte de funil, e mostra a base que
 * está usando no cabeçalho, pra ninguém precisar adivinhar de onde vem o número.
 */

const MIN_ANALISADAS = 3
/** venda de verdade — fora pós-venda, não-cliente e conversa curta demais pra julgar */
const COMERCIAIS = new Set(['venda', 'negociacao', 'perdida'])

type Aba = 'situacao' | 'objecoes' | 'produtos'
type Lado = 'ia' | 'equipe'

/**
 * A leitura em prosa — as mesmas seções que o card sempre teve, porque é ela que dá a
 * interpretação qualitativa que contagem nenhuma dá. A diferença é que agora vem em JSON
 * estruturado, e não como um blob de texto: o modelo antigo pedia negrito em *asterisco*
 * e a tela renderizava com `whitespace-pre-line`, então os asteriscos apareciam literais.
 */
type Acao = { titulo: string; porque: string; regra: string }
type Analise = {
  objecoes?: string[]
  produtos?: string[]
  preco?: string
  acoes?: Acao[]
}

export default function InsightsAmanda({
  leads, leadsLeitura, periodo, customFrom, customTo, origemFiltro, idOrigem, compraram, toast,
}: Props) {
  const [lado, setLado] = useState<Lado>('ia')
  const [analise, setAnalise] = useState<Analise | null>(null)
  const [copiada, setCopiada] = useState<number | null>(null)
  const [gerando, setGerando] = useState(false)
  const [aba, setAba] = useState<Aba>('situacao')

  const faixaAtual = useMemo(
    () => intervaloAtual(periodo, customFrom, customTo),
    [periodo, customFrom, customTo]
  )
  const faixaAnterior = useMemo(
    () => periodoAnterior(periodo, customFrom, customTo),
    [periodo, customFrom, customTo]
  )

  const base = useMemo(() => {
    // faixa null = "tudo": sem recorte de data
    const noPeriodo = (l: CrmLead) => faixaAtual === null || dentroDe(dataAtividade(l), faixaAtual)
    const doCanal = (l: CrmLead) => origemFiltro === 'todas' || idOrigem(l) === origemFiltro

    const doRecorte = leads.filter(l => noPeriodo(l) && doCanal(l))
    // fornecedor, costureira parceira, conversa interna, engano: não são cliente e não
    // dizem nada sobre o atendimento. Ficam fora da conta e o cabeçalho diz quantas foram.
    const naoCliente = doRecorte.filter(l => l.classificacao_ia === 'sem_interesse')
    const conversas = doRecorte.filter(l => l.classificacao_ia !== 'sem_interesse')
    // Desde 02/10 o lado da IA lê só o TRECHO DA AMANDA (antes da equipe assumir,
    // classificar-fases, 0029). "analisada" = o trecho dela foi lido; array vazio conta:
    // quer dizer "li e não havia objeção", que é diferente de "nunca li". Conversa lida sem
    // trecho da IA (a equipe atendeu direto) fica de fora e o cabeçalho diz quantas.
    const analisadas = conversas.filter(l => l.ia_objecao_tags != null)
    const pendentes = conversas.filter(leituraPendente).length
    const semIa = conversas.filter(l => !leituraPendente(l) && l.ia_objecao_tags == null).length

    const doPeriodoAnterior = faixaAnterior
      ? leads.filter(l => dentroDe(dataAtividade(l), faixaAnterior) && doCanal(l))
      : []
    const anteriores = doPeriodoAnterior.filter(l =>
      l.classificacao_ia !== 'sem_interesse' && l.ia_objecao_tags != null)

    return { doRecorte, doPeriodoAnterior, conversas, analisadas, naoCliente, pendentes, semIa, anteriores }
  }, [leads, faixaAtual, faixaAnterior, origemFiltro, idOrigem])

  const ranking = useMemo(() => {
    const conta = (arr: CrmLead[]) => {
      const m = new Map<string, number>()
      for (const l of arr) for (const t of l.ia_objecao_tags ?? []) m.set(t, (m.get(t) ?? 0) + 1)
      return m
    }
    const atual = conta(base.analisadas)
    const antes = conta(base.anteriores)
    const denominador = base.analisadas.length || 1

    return OBJECOES
      .map(o => ({
        objecao: o,
        n: atual.get(o.id) ?? 0,
        pct: ((atual.get(o.id) ?? 0) / denominador) * 100,
        delta: variacaoPct(atual.get(o.id) ?? 0, antes.get(o.id) ?? 0),
      }))
      .filter(r => r.n > 0)
      .sort((a, b) => b.n - a.n)
  }, [base])

  const porProduto = useMemo(() => {
    const m = new Map<string, { n: number; comObjecao: number }>()
    for (const l of base.analisadas) {
      const p = acharProduto(l.produto_familia)
      const at = m.get(p.id) ?? { n: 0, comObjecao: 0 }
      at.n++
      if ((l.ia_objecao_tags ?? []).length) at.comObjecao++
      m.set(p.id, at)
    }
    return [...m.entries()]
      .map(([id, v]) => ({
        id,
        rotulo: id === SEM_PRODUTO.id ? SEM_PRODUTO.rotulo : acharProduto(id).rotulo,
        ...v,
        pct: (v.n / (base.analisadas.length || 1)) * 100,
      }))
      .sort((a, b) => b.n - a.n)
  }, [base])

  /** conversas de uma objeção — o drill-down que deixa conferir se a etiqueta bate */
  const conversasDa = (tag: string) =>
    base.analisadas
      .filter(l => (l.ia_objecao_tags ?? []).includes(tag))
      .sort((a, b) => new Date(dataAtividade(b)).getTime() - new Date(dataAtividade(a)).getTime())

  const comerciais = base.analisadas.filter(l => COMERCIAIS.has(l.classificacao_ia ?? ''))
  const cobertura = base.conversas.length
    ? Math.round((base.analisadas.length / base.conversas.length) * 100)
    : 0

  async function gerar() {
    if (gerando) return
    setGerando(true)
    try {
      // A análise continua sendo prosa — é ela que dá a leitura qualitativa que os
      // números sozinhos não dão. O que mudou é a FUNDAÇÃO: antes o modelo recebia 40
      // conversas cruas e estimava a ordem de importância (e errava: chamava de 2ª
      // objeção mais comum uma que existia em 1 conversa). Agora recebe a contagem já
      // apurada mais os motivos reais, então descreve sem inventar ênfase.
      const topo = ranking.slice(0, 6).map(r => {
        const exemplos = conversasDa(r.objecao.id)
          .map(l => l.ia_motivo)
          .filter(Boolean)
          .slice(0, 3)
        return `- ${r.objecao.rotulo}: ${r.n} de ${base.analisadas.length} conversas` +
          (exemplos.length ? `\n    casos reais: ${exemplos.join(' / ')}` : '')
      })
      const produtos = porProduto.filter(p => p.id !== SEM_PRODUTO.id).slice(0, 5)
        .map(p => `- ${p.rotulo}: ${p.n} conversas, ${p.comObjecao} com objeção`)
      const sens = ['alta', 'media', 'baixa']
        .map(s => `${s}: ${base.analisadas.filter(l => l.ia_sensibilidade_preco === s).length}`)
        .join(', ')

      const prompt = `Você é analista comercial da Sombrear (cortinas e persianas sob medida em Rio Preto).
Abaixo estão CONTAGENS REAIS já apuradas das conversas de WhatsApp do período, só no trecho atendido pela Amanda
(a IA da recepção), antes de a equipe assumir — não são estimativas, não são amostra.

Base: ${base.analisadas.length} conversas analisadas. Dessas, ${comerciais.length} são de venda; o resto é pós-venda ou conversa curta demais para julgar.
Sensibilidade a preço declarada nas conversas — ${sens}.

OBJEÇÕES (com casos reais de cada uma):
${topo.join('\n') || 'nenhuma objeção registrada no período'}

PRODUTOS:
${produtos.join('\n') || 'nenhum produto identificado'}

Responda SOMENTE com JSON válido neste formato:
{"objecoes":["..."],"produtos":["..."],"preco":"...","acoes":[{"titulo":"...","porque":"...","regra":"..."}]}

ESTILO DE ESCRITA (importante — é assim que a loja lê melhor):
Comece a frase pelo ASSUNTO e ponha o detalhe concreto entre parênteses.
Certo:  "Insegurança visual sobre tecidos (dúvidas de visibilidade entre Tela Solar 1% e 3%, 4 conversas, pedindo foto real)."
Errado: "A maior incidência foi de insegurança visual, totalizando 4 conversas."
Nunca abra com "A maior incidência foi", "Observa-se que", "Destaca-se", "É possível notar" nem
com o número. O número entra dentro do parêntese, junto do detalhe.

- "objecoes": até 4 frases nesse estilo. Cada uma nomeia a objeção e explica o que ela é na prática, com o número real no parêntese. Ordene pela contagem, não pela sua intuição.
- "produtos": até 4 frases no mesmo estilo, sobre o que está sendo pedido e onde a objeção se concentra.
- "preco": 2 a 3 frases sobre o quanto o preço pesa neste período, ancoradas nos números acima.
- "acoes": 2 a 3 ações concretas, a mais valiosa primeiro. Em cada uma:
   · "titulo": o que fazer, em até 8 palavras.
   · "porque": o número que justifica, em uma frase.
   · "regra": o texto PRONTO para colar no prompt da atendente Amanda (o agente de WhatsApp),
     escrito como instrução direta a ela, em 1 a 3 frases. Ex.: "Quando o cliente perguntar
     sobre visibilidade do tecido, envie a foto comparativa antes de mandar o valor."

Regras: não invente número que não esteja acima. Não repita a lista crua — interprete.
Se a base for pequena, diga que é pequena em vez de generalizar.
A Sombrear FAZ limpeza e manutenção em alguns modelos — nunca proponha regra que negue esse serviço.`

      const { data, error } = await supabase.functions.invoke('gemini-chat', {
        body: { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
      })
      if (error) throw new Error(error.message)
      const texto: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
      if (!texto.trim()) throw new Error('Resposta vazia')
      // gemini-chat é proxy cru e não força responseMimeType, então a resposta às vezes
      // vem embrulhada em cerca de markdown — recorta do primeiro { ao último }
      const a = texto.indexOf('{'), b = texto.lastIndexOf('}')
      if (a < 0 || b <= a) throw new Error('A IA respondeu fora do formato. Tente de novo.')
      setAnalise(JSON.parse(texto.slice(a, b + 1)) as Analise)
    } catch (err) {
      console.error('[InsightsAmanda]', err)
      toast('error', err instanceof Error ? err.message : 'Não foi possível gerar a leitura.')
    } finally {
      setGerando(false)
    }
  }

  const rotuloDelta = rotuloAnterior(periodo)

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Brain className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="font-display text-sm font-semibold tracking-wide">O que a IA leu nas conversas</h2>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className={segmentado.trilho}>
          {([['situacao', 'Situação'], ['objecoes', 'Objeções'], ['produtos', 'Por produto']] as const).map(([id, rotulo]) => (
            <button key={id} onClick={() => setAba(id)} aria-pressed={aba === id}
              className={cn(segmentado.item, aba === id ? segmentado.ativo : segmentado.inativo)}>
              {rotulo}
            </button>
          ))}
        </div>
        {/* A conversa é partida na passagem para a equipe (02/10): cada lado vê só o seu trecho.
            Só em Objeções: "Por produto" existe só do lado da IA. */}
        {aba === 'objecoes' && (
          <div className={cn(segmentado.trilho, 'sm:ml-auto')}>
            {([['ia', 'Atendimento da IA'], ['equipe', 'Atendimento da equipe']] as const).map(([id, rotulo]) => (
              <button key={id} onClick={() => setLado(id)} aria-pressed={lado === id}
                className={cn(segmentado.item, lado === id ? segmentado.ativo : segmentado.inativo)}>
                {rotulo}
              </button>
            ))}
          </div>
        )}
      </div>

      {aba === 'situacao' ? (
        <ClassificadorConversas leads={leadsLeitura} toast={toast} />
      ) : aba === 'objecoes' && lado === 'equipe' ? (
        <InsightsEquipe leads={base.doRecorte} anteriores={base.doPeriodoAnterior}
          compraram={compraram} rotuloDelta={rotuloDelta} toast={toast} />
      ) : (
      <>
      {/* Cobertura: de onde vem o número. Curta na tela, o detalhe no ⓘ (cliente, 12/2026). */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="text-xs tabular-nums text-muted-foreground">
          <InfoTooltip
            label={`${base.analisadas.length} de ${base.conversas.length} conversas lidas`}
            tip={[
              `${base.analisadas.length} com o trecho da Amanda lido (${cobertura}%)`,
              base.semIa > 0 ? `${base.semIa} sem a Amanda (a equipe atendeu direto)` : null,
              base.naoCliente.length > 0 ? `${base.naoCliente.length} fora por não ser cliente` : null,
              base.pendentes > 0 ? `${base.pendentes} esperando leitura (roda sozinha a cada 20 minutos)` : null,
            ].filter(Boolean).join(' · ')}
          />
        </p>
        {base.analisadas.length >= MIN_ANALISADAS && (
          <button
            onClick={gerar}
            disabled={gerando}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={cn('h-3 w-3', gerando && 'animate-spin')} aria-hidden="true" />
            {analise ? 'Refazer leitura' : 'Ler o período'}
          </button>
        )}
      </div>

      {base.analisadas.length < MIN_ANALISADAS ? (
        <div className="flex items-center gap-3 rounded-lg bg-muted/40 px-4 py-3.5">
          <Sparkles className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            Ainda não há conversa com o trecho da Amanda lido neste período
            (<span className="font-semibold text-foreground">{base.analisadas.length}</span> de {MIN_ANALISADAS}).
            A leitura roda sozinha a cada 20 minutos; escolha um período maior se precisar.
          </p>
        </div>
      ) : (
        <>
          {aba === 'objecoes' && (
            ranking.length === 0 ? (
              <p className="rounded-lg bg-muted/30 px-4 py-3.5 text-sm text-muted-foreground">
                Nenhuma objeção registrada nas {base.analisadas.length} conversas analisadas — ninguém
                declarou um motivo para travar. Isso é resultado legítimo, não falta de dado.
              </p>
            ) : (
              <RankingEtiquetas
                linhas={ranking.map(({ objecao, n, pct, delta }) => ({
                  id: objecao.id, rotulo: objecao.rotulo, cor: objecao.cor, dica: objecao.dica, n, pct, delta,
                }))}
                conversasDe={conversasDa}
                fraseDe={l => l.ia_motivo}
                rotuloDelta={rotuloDelta}
                limite={5}
              />
            )
          )}

          {aba === 'produtos' && (
            <div className="space-y-2.5">
              {porProduto.map(p => (
                <div key={p.id}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium">{p.rotulo}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {p.n} <span className="text-muted-foreground/50">· {p.comObjecao} com objeção</span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted/40">
                    <div className="h-full rounded-full bg-foreground/25 transition-all duration-500" style={{ width: `${Math.max(p.pct, 2)}%` }} />
                  </div>
                </div>
              ))}
              {porProduto.some(p => p.id === SEM_PRODUTO.id) && (
                <p className="pt-1 text-[11px] text-muted-foreground">
                  “{SEM_PRODUTO.rotulo}” são conversas em que o cliente não disse o modelo —
                  ficam aqui em vez de serem chutadas para um produto qualquer.
                </p>
              )}
            </div>
          )}

          {/* Bloco ÚNICO, corrido — sem cartão dentro de cartão. A leitura desce de cima
              a baixo como um texto, que é o formato que funcionava antes: quem lê quer
              percorrer o raciocínio inteiro, não visitar cinco caixinhas. A separação
              entre seções é feita por respiro e peso de título, não por borda. */}
          {analise && (
            <div className="mt-4 space-y-5 rounded-lg bg-muted/25 px-5 py-4">
              {([
                ['Objeções mais comuns', analise.objecoes],
                ['Produtos e tecidos mais pedidos', analise.produtos],
              ] as const).map(([titulo, itens]) =>
                itens?.length ? (
                  <section key={titulo}>
                    <h3 className="mb-2 text-sm font-semibold text-foreground">{titulo}</h3>
                    <ul className="space-y-1.5">
                      {itens.map((t, i) => (
                        <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/85">
                          <span aria-hidden="true" className="select-none text-muted-foreground/40">•</span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null
              )}

              {analise.preco && (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">Sensibilidade a preço</h3>
                  <p className="text-sm leading-relaxed text-foreground/85">{analise.preco}</p>
                </section>
              )}

              {/* As ações: a IA PROPÕE a regra pronta, quem aplica é gente. Nada daqui
                  entra no prompt da Amanda sozinho — por decisão, não por limitação.
                  A regra fica recuada como citação (borda só à esquerda) em vez de num
                  cartão: distingue do texto sem quebrar o fluxo da leitura. */}
              {analise.acoes?.length ? (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">O que fazer a respeito</h3>
                  <div className="space-y-3.5">
                    {analise.acoes.map((a, i) => (
                      <div key={i}>
                        <p className="text-sm font-medium text-foreground">{a.titulo}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-foreground/85">{a.porque}</p>
                        {a.regra && (
                          <div className="mt-1.5 border-l-2 border-primary/30 pl-3">
                            <p className="text-sm italic leading-relaxed text-foreground/75">“{a.regra}”</p>
                            <button
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(a.regra)
                                  setCopiada(i)
                                  setTimeout(() => setCopiada(c => (c === i ? null : c)), 2000)
                                } catch {
                                  toast('error', 'Não consegui copiar — selecione o texto e copie à mão.')
                                }
                              }}
                              className="mt-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                            >
                              {copiada === i ? 'Copiado' : 'Copiar regra para o prompt'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Sugestão da IA — nada é aplicado no prompt da Amanda automaticamente.
                    Você lê, edita se quiser, e aplica quando decidir.
                  </p>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}
      </>
      )}
    </div>
  )
}
