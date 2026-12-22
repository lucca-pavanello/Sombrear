/**
 * A aba Agente IA e as suas visões: a Visão geral (leads, funil, insights), as Ligações
 * (o que a Amanda de voz atendeu: resumo, gravação e conversa) e o Testar IA (conversar com
 * a Amanda como cliente, sem mandar nada pra ninguém, e corrigir as respostas).
 *
 * Mora aqui, e não dentro de TabAgenteIA, porque aquele arquivo tem saídas antecipadas
 * para carregando e para erro: o seletor desapareceria justamente enquanto a Visão geral
 * carrega, e quem quer as Ligações ficaria preso esperando uma tela que nem ia usar.
 *
 * As Ligações seguem a régua da `ligacoes` (0032): toda a equipe que vê o Agente IA,
 * porque é ela quem responde o cliente depois da ligação.
 */
import { lazy, Suspense, useState } from 'react'
import TabAgenteIA from '@/components/tabs/TabAgenteIA'
import { AcoesDaArea } from '@/components/shared/CabecalhoArea'

// só carrega quando alguém abre: a Visão geral é o que a maioria usa
const Ligacoes = lazy(() => import('@/components/agente/Ligacoes'))
const TestarIA = lazy(() => import('@/components/agente/testar/TestarIA'))

type Visao = 'geral' | 'ligacoes' | 'testar'

const VISOES: { id: Visao; rotulo: string }[] = [
  { id: 'geral', rotulo: 'Visão geral' },
  { id: 'ligacoes', rotulo: 'Ligações' },
  { id: 'testar', rotulo: 'Testar IA' },
]

const CARREGANDO = <div className="h-64 animate-pulse superficie" />

export default function AbaAgente({ resetKey }: { resetKey?: number } = {}) {
  const [visao, setVisao] = useState<Visao>('geral')
  const atual = visao
  const [abriuTestar, setAbriuTestar] = useState(false)
  if (atual === 'testar' && !abriuTestar) setAbriuTestar(true)

  return (
    <div className="space-y-4">
      <AcoesDaArea area="agente-ia">
        <div data-laminas role="group" aria-label="Visão da aba Agente IA" className="flex gap-1.5">
          {VISOES.map(v => (
            <button key={v.id} type="button" onClick={() => setVisao(v.id)} aria-pressed={atual === v.id}
              data-ativa={atual === v.id} className="lamina-aba">
              {v.rotulo}
            </button>
          ))}
        </div>
      </AcoesDaArea>

      {/* a Visão geral fica montada: trocar de visão e voltar não recarrega a lista
          inteira de leads nem perde o filtro que a pessoa tinha escolhido */}
      <div className={atual === 'geral' ? undefined : 'hidden'}>
        <TabAgenteIA resetKey={resetKey} />
      </div>
      {atual === 'ligacoes' && (
        <Suspense fallback={CARREGANDO}>
          <Ligacoes />
        </Suspense>
      )}
      {/* depois de aberta fica montada: olhar a Visão geral e voltar não apaga a conversa de teste */}
      {abriuTestar && (
        <div className={atual === 'testar' ? undefined : 'hidden'}>
          <Suspense fallback={CARREGANDO}>
            <TestarIA />
          </Suspense>
        </div>
      )}
    </div>
  )
}
