import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEstoqueProdutos, useEstoqueProdutosAlerta } from '@/hooks/useEstoqueProdutos'
import { useProfile } from '@/hooks/useProfile'
import EstoqueDashboard from '@/components/estoque/dashboard/EstoqueDashboard'
import EstoqueProdutosTable from '@/components/estoque/EstoqueProdutosTable'
import NovoProdutoForm from '@/components/estoque/NovoProdutoForm'
import NovaMovimentacaoForm from '@/components/estoque/NovaMovimentacaoForm'
import ContagemFotoModal from '@/components/estoque/contagem/ContagemFotoModal'
import { Camera, History, Package, PackagePlus, Scissors, Store, Truck } from 'lucide-react'
import { CabecalhoAba, AvisoAcionavel, botaoDoAviso } from '@/components/shared/CabecalhoAba'
import { ORDEM_SUBABAS, labelDaAba } from '@/lib/estoque/abas'
import { avisoMateriaisParados, diaMes } from '@/lib/estoque/avisos'
import FornecedoresTable from '@/components/estoque/FornecedoresTable'
import EntradaRapidaForm from '@/components/estoque/EntradaRapidaForm'
import EntradasHistoricoTable from '@/components/estoque/EntradasHistoricoTable'
import LocalizacoesTable from '@/components/estoque/LocalizacoesTable'
import SobrasTable from '@/components/estoque/SobrasTable'
import MercadoLivreView from '@/components/estoque/MercadoLivreView'
import AnalisesView from '@/components/estoque/AnalisesView'
import AcoesView from '@/components/estoque/AcoesView'
import SugestaoCompraView from '@/components/estoque/sugestao/SugestaoCompraView'
import RegistroVendasView from '@/components/estoque/RegistroVendasView'
import VendaDetalheView from '@/components/estoque/VendaDetalheView'
import LeadTimeView from '@/components/estoque/LeadTimeView'
import PontoPedidoView from '@/components/estoque/PontoPedidoView'
import MoverItensView from '@/components/estoque/MoverItensView'
import ConfiguracaoView from '@/components/estoque/ConfiguracaoView'
import { ChatDrawer } from '@/components/estoque/chat/ChatDrawer'
import { ConfirmacaoAcao } from '@/components/estoque/chat/ConfirmacaoAcao'
import { isAIEstoqueEnabled } from '@/components/estoque/chat/featureFlag'
import type { EstoqueProduto, EstoqueProdutoAlerta } from '@/lib/supabase'
import type { ToastType } from '@/hooks/useToast'

// ─── Tipos ────────────────────────────────────────────────────────────────────

type TipoMov = 'entrada' | 'saida' | 'ajuste' | 'perda'

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  toast: (type: ToastType, message: string) => void
  resetKey?: number
  subTab: string
}

// ─── Componente principal ─────────────────────────────────────────────────────

// Ordem, nomes e grupos das sub-abas moram em `@/lib/estoque/abas`.
const SUBTAB_ORDER = ORDEM_SUBABAS

export default function TabEstoque({ toast, subTab }: Props) {
  const navigate = useNavigate()
  function goTo(sub: string) { navigate(`/estoque/${sub}`) }

  // Subtab slide direction
  const prevSubRef = useRef(subTab)
  const [subDir, setSubDir] = useState<'right' | 'left'>('right')
  useEffect(() => {
    const prev = prevSubRef.current
    if (prev === subTab) return
    const prevIdx = SUBTAB_ORDER.indexOf(prev)
    const nextIdx = SUBTAB_ORDER.indexOf(subTab)
    setSubDir(nextIdx >= prevIdx ? 'right' : 'left')
    prevSubRef.current = subTab
  }, [subTab])

  // Modal states
  const [novoProdutoOpen, setNovoProdutoOpen] = useState(false)
  const [editandoProduto, setEditandoProduto] = useState<EstoqueProduto | null>(null)
  const [movOpen, setMovOpen] = useState(false)
  const [movTipo, setMovTipo] = useState<TipoMov>('entrada')
  const [movProduto, setMovProduto] = useState<EstoqueProduto | null>(null)
  const [vendaDetalheId, setVendaDetalheId] = useState<string | null>(null)
  const [contagemFotoOpen, setContagemFotoOpen] = useState(false)

  // Data
  const { data: produtos = [] } = useEstoqueProdutos()
  const { data: alertas = [] } = useEstoqueProdutosAlerta()
  const { data: profile } = useProfile()

  const avisoMateriais = avisoMateriaisParados(produtos, new Date())
  const botaoContagem = (
    <button
      type="button"
      onClick={() => setContagemFotoOpen(true)}
      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <Camera className="h-3.5 w-3.5" aria-hidden="true" /> Contagem por foto
    </button>
  )

  const responsavel = profile?.full_name ?? profile?.email ?? 'Usuário'
  const userId = profile?.id

  function handleNovoProduto() {
    setEditandoProduto(null)
    setNovoProdutoOpen(true)
  }

  function handleEditarProduto(p: EstoqueProduto) {
    setEditandoProduto(p)
    setNovoProdutoOpen(true)
  }

  function handleMovimentar(p: EstoqueProduto | EstoqueProdutoAlerta, tipo: TipoMov) {
    setMovProduto(p as EstoqueProduto)
    setMovTipo(tipo)
    setMovOpen(true)
  }

  return (
    <div className="space-y-5">
      <div key={subTab} className={subDir === 'right' ? 'tab-active-right' : 'tab-active-left'}>
      {/* ── Drill-down breadcrumb (para lead-time / mover / sugestao) ── */}
      {(subTab === 'lead-time' || subTab === 'mover' || subTab === 'sugestao' || subTab === 'ponto-pedido') && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <button
            onClick={() => goTo('acoes')}
            className="hover:text-foreground hover:underline transition-colors"
          >
            {labelDaAba('acoes')}
          </button>
          <span>/</span>
          <span className="text-foreground font-medium">
            {subTab === 'lead-time' ? 'O que está parado' :
             subTab === 'mover' ? 'Como reorganizar' :
             subTab === 'ponto-pedido' ? 'Quando comprar' :
             'O que comprar agora'}
          </span>
        </div>
      )}

      {/* ── Conteúdo ── */}

      {subTab === 'visao-geral' && (
        <EstoqueDashboard
          toast={toast}
          produtos={produtos}
          alertas={alertas}
          onMovimentar={handleMovimentar}
          onNavigateToLeadTime={() => goTo('acoes')}
          onNavigateToAnalises={() => goTo('analises')}
          onNavigateToSugestao={() => goTo('acoes')}
          onNavigateToLocalizacoes={() => goTo('localizacoes')}
        />
      )}

      {subTab === 'analises' && <AnalisesView toast={toast} />}

      {subTab === 'acoes' && <AcoesView onDrillDown={(st) => goTo(st)} />}

      {subTab === 'produtos' && (
        <div className="space-y-4">
          <CabecalhoAba
            icone={Package}
            titulo="Materiais"
            oQueE="tecidos, ferragens, acessórios e miudezas que a loja compra para produzir."
            comoFunciona={[
              'Cada material tem saldo, mínimo e custo médio.',
              'O saldo muda quando alguém lança uma entrada, uma baixa ou uma contagem por foto.',
              'Localização, preço de venda, ABC, cobertura e margem ficam escondidas: ligue no botão Colunas.',
            ]}
            acoes={!avisoMateriais && botaoContagem}
          />
          {avisoMateriais && (
            <AvisoAcionavel icone={History} titulo={`Saldos da contagem de ${diaMes(avisoMateriais.ultima)}`}>
              <p>Nenhuma entrada ou saída mexeu nos saldos desde então. A forma mais rápida de atualizar é a contagem por foto.</p>
              <button type="button" onClick={() => setContagemFotoOpen(true)} className={`${botaoDoAviso} mt-2 inline-flex items-center gap-1.5`}>
                <Camera className="h-3 w-3" aria-hidden="true" /> Contagem por foto
              </button>
            </AvisoAcionavel>
          )}
          <EstoqueProdutosTable
            toast={toast}
            onNovoProduto={handleNovoProduto}
            onEditar={handleEditarProduto}
            onMovimentar={handleMovimentar}
          />
        </div>
      )}

      {subTab === 'fornecedores' && (
        <div className="space-y-4">
          <CabecalhoAba
            icone={Truck}
            titulo="Fornecedores"
            oQueE="contato e condição de cada fornecedor: prazo de entrega, pagamento e desconto."
            comoFunciona={[
              'O WhatsApp de cada um abre direto pela tabela.',
              'Remover desativa o fornecedor; o histórico dele continua guardado.',
            ]}
          />
          <FornecedoresTable toast={toast} />
        </div>
      )}

      {subTab === 'localizacoes' && (
        <div className="space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold">Onde fica</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Os lugares físicos da sua loja. Use isso pra organizar onde cada produto fica.
            </p>
          </div>
          <LocalizacoesTable toast={toast} />
        </div>
      )}

      {subTab === 'sobras' && (
        <div className="space-y-4">
          <CabecalhoAba
            icone={Scissors}
            titulo="Sobras"
            oQueE="peças prontas que sobraram de produção e não vão ser refeitas. Cada linha é uma peça só."
            destaque={{ rotulo: 'Medida', texto: 'é a da peça pronta, não a do vão.' }}
            comoFunciona={[
              'Digite a medida do vão em "Tem peça que serve?" para ver só as peças disponíveis iguais ou maiores.',
              'As medidas já são finais: a peça está cortada, então não se soma acréscimo.',
              'Vendida e Reservar mudam a situação da peça. Nada é apagado: a vendida fica no histórico ("Mostrar vendidas").',
            ]}
          />
          <SobrasTable toast={toast} />
        </div>
      )}

      {subTab === 'mercado-livre' && (
        <div className="space-y-4">
          <CabecalhoAba
            icone={Store}
            titulo="Mercado Livre"
            oQueE="a leitura de domingo e o que falta para anunciar as sobras: preço e 4 fotos por tecido."
            comoFunciona={[
              'A leitura de domingo é gravada sozinha toda semana: o que procuraram no Mercado Livre e como foram os nossos anúncios.',
              'Preço e fotos são definidos uma vez por tecido e valem para todas as peças dele.',
              'Publicar de verdade ainda depende da credencial do Mercado Livre.',
            ]}
          />
          <MercadoLivreView toast={toast} />
        </div>
      )}

      {subTab === 'entradas' && (
        <div className="space-y-4">
          <CabecalhoAba
            icone={PackagePlus}
            titulo="Entradas"
            oQueE="toda compra de material que chega na loja."
            destaque={{ rotulo: 'O que acontece', texto: 'o saldo do material sobe e o custo médio é recalculado.' }}
            comoFunciona={[
              'Escolha o material, diga quanto chegou e quanto custou. Nota fiscal e fornecedor são opcionais.',
              'O histórico logo abaixo mostra as últimas entradas.',
            ]}
          />
          <EntradaRapidaForm toast={toast} />
          <EntradasHistoricoTable />
        </div>
      )}

      {subTab === 'vendas' && (
        vendaDetalheId
          ? <VendaDetalheView vendaId={vendaDetalheId} onVoltar={() => setVendaDetalheId(null)} />
          : (
            <div className="space-y-5">
              <div className="text-center">
                <h3 className="font-display text-base font-semibold">Baixas avulsas</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Saída de material vendido avulso, fora de um pedido. O estoque desce automaticamente.
                </p>
              </div>
              <RegistroVendasView toast={toast} responsavel={responsavel} userId={userId} onVerDetalhe={setVendaDetalheId} />
            </div>
          )
      )}

      {/* Drill-downs de Análises */}
      {subTab === 'lead-time'    && <LeadTimeView toast={toast} />}
      {subTab === 'mover'        && <MoverItensView toast={toast} />}
      {subTab === 'sugestao'     && <SugestaoCompraView toast={toast} />}
      {subTab === 'ponto-pedido' && <PontoPedidoView toast={toast} />}

      {subTab === 'configuracao' && (
        <div className="space-y-5">
          <div className="text-center">
            <h3 className="font-display text-base font-semibold">Ajustes de cálculo</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Parâmetros que afetam os cálculos do sistema. Mude com cuidado.
            </p>
          </div>
          <ConfiguracaoView toast={toast} />
        </div>
      )}
      </div>

      {/* ── Modais ── */}
      <NovoProdutoForm
        open={novoProdutoOpen}
        onClose={() => { setNovoProdutoOpen(false); setEditandoProduto(null) }}
        toast={toast}
        editando={editandoProduto}
        responsavel={responsavel}
      />

      <NovaMovimentacaoForm
        open={movOpen}
        onClose={() => { setMovOpen(false); setMovProduto(null) }}
        toast={toast}
        tipoInicial={movTipo}
        produtoInicial={movProduto}
        responsavel={responsavel}
        userId={userId}
      />

      <ContagemFotoModal
        open={contagemFotoOpen}
        onClose={() => setContagemFotoOpen(false)}
        toast={toast}
        responsavel={responsavel}
        userId={userId}
      />

      {isAIEstoqueEnabled() && (
        <>
          <ChatDrawer />
          <ConfirmacaoAcao />
        </>
      )}
    </div>
  )
}
