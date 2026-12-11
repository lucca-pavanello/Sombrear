// Uma rodada da conversa de teste (sub-aba "Testar IA" do Agente IA), no molde do teste do motor do MIP
// (be-authority-ecossistema/plataforma/motor/teste.ts): o mesmo caminho da Amanda (handoff de frases fixas,
// Secretaria com as 5 ferramentas, bolhas), sem canal e sem banco. O histórico vem da tela a cada pedido.
//
// O QUE O TESTE NÃO FAZ, por construção (portasDeTeste): não fala com o Chatwoot nem com a Uazapi, não grava
// lead, CRM, orçamento, memória nem execução, e não avisa grupo. As únicas saídas são o modelo (Muse) e a
// leitura das tabelas de preço. Porta de escrita chamada no teste LANÇA: se um dia o caminho da Amanda ganhar
// uma escrita nova, o teste quebra em vez de escrever calado.
import { rodarAgente, historicoDaMemoria, linhasDaRodada, PAROU_NAS_VOLTAS, type LinhaMemoria } from '../_motor/laco.ts'
import type { Modelo } from '../_motor/modelo.ts'
import { TEXTOS } from './vivo/textos.ts'
import type { Json } from './rodar.ts'
import { camposDaMensagem, memoriaCliente, sistemaDaSecretaria, textoDaSecretaria } from './turno.ts'
import { decidirHandoff, chaveEstado } from './handoff.ts'
import { definicoes, executor } from './ferramentas.ts'
import { dividirEmBolhas, escolherFotoModelo, marcador } from './bolhas.ts'
import type { Portas } from './tipos.ts'

/** o que a tela mostra embaixo da resposta: o que a Amanda faria no WhatsApp além de escrever */
export type AcaoTeste = { nome: string; args: Record<string, unknown> }
/** `texto` do agente = a saída crua daquela rodada (a tela devolve como recebeu); `fixa` = frase fixa do handoff */
export type TurnoTeste = { autor: 'cliente' | 'agente'; texto: string; fixa?: boolean }
/** o que a conversa de verdade guarda fora do modelo: as etiquetas do Chatwoot e a memória do nó de handoff */
export type EstadoTeste = { etiquetas: string[]; memoria: Record<string, unknown> }
export type RodadaTeste = {
  bolhas: string[]; saida: string; fixa: boolean; acoes: AcaoTeste[]; imagens: string[]; estado: EstadoTeste; com_equipe: boolean
  uso: { entrada: number; saida: number }
}
export type CorrecaoTeste = { id: number; comentario: string; resposta: string; cliente: string }

export const MAX_TURNOS_TESTE = 30
export const MAX_CORRECOES = 40
/** as mesmas 3 tentativas do "if_vazio | retry_stella" (amanda.ts) */
const TENTATIVAS = 3
/** tabelas que o teste pode LER: os preços das calculadoras e as fotos de referência dos modelos */
export const TABELA_DE_LEITURA = /^(precos_[a-z0-9_]+|modelo_fotos_referencia)(\?|$)/
const CONVERSA_TESTE = 0

const recusa = (oQue: string) => () => Promise.reject(new Error(`o teste não ${oQue}`))

/**
 * As portas do teste: só o modelo e a leitura de preços são de verdade. Não nasce de `criarPortas`: aqui não
 * existe token de Chatwoot nem de Uazapi para vazar por um caminho esquecido.
 */
export function portasDeTeste(o: {
  modelo: Modelo; completar: Portas['completar']; lerTabela: (nome: string) => Promise<Json[]>; estado: EstadoTeste; agora: Date
}): Portas {
  const chave = chaveEstado(CONVERSA_TESTE)
  return {
    agora: () => o.agora,
    esperar: () => Promise.resolve(),
    novoId: () => 'teste',
    chatwoot: {
      mensagens: recusa('lê o Chatwoot'), conversa: recusa('lê o Chatwoot'), enviarTexto: recusa('envia mensagem'),
      enviarArquivo: recusa('envia arquivo'), etiquetar: recusa('põe etiqueta'), lerEtiquetas: recusa('lê o Chatwoot'),
      gravarEtiquetas: recusa('põe etiqueta'), atualizarContato: recusa('muda contato'), nota: recusa('escreve nota'), baixar: recusa('baixa mídia'),
    },
    banco: {
      modo: () => Promise.resolve('sombra'),
      iaResponde: () => Promise.resolve('1'),
      lead: () => Promise.resolve(null),
      criarLead: recusa('cria lead'), reativarHistorico: recusa('mexe no CRM'), crmSegueVivo: recusa('mexe no CRM'), atualizarLead: recusa('mexe no CRM'),
      tabela: (nome) => (TABELA_DE_LEITURA.test(nome) ? o.lerTabela(nome) : Promise.reject(new Error(`o teste não lê a tabela ${nome.split('?')[0]}`))),
      inserir: recusa('grava no banco'),
      memoria: { ler: () => Promise.resolve([]), gravar: recusa('grava memória') },
      entrada: { empilhar: recusa('empilha mensagem'), ultimaPendente: recusa('lê a pilha'), temPendente: () => Promise.resolve(false), consumir: recusa('lê a pilha') },
      trava: { pegar: recusa('usa a trava'), soltar: recusa('usa a trava') },
      // a memória do nó de handoff (perguntas de cortina) vive na tela: vai e volta a cada rodada
      estado: {
        ler: (k) => Promise.resolve(k === chave && Object.keys(o.estado.memoria).length ? { valor: o.estado.memoria, em: o.agora.toISOString() } : null),
        gravar: (k, valor) => { if (k === chave) o.estado.memoria = (valor ?? {}) as Record<string, unknown>; return Promise.resolve() },
        apagar: () => Promise.resolve(),
      },
      execucao: { abrir: recusa('grava execução'), fechar: recusa('grava execução') },
      aviso: recusa('registra aviso'),
    },
    modelo: o.modelo,
    completar: o.completar,
    transcrever: () => Promise.resolve(''),
    avisos: { grupo: recusa('avisa o grupo'), alerta: recusa('manda alerta') },
    catalogo: () => Promise.resolve(null),
    midiaFixa: () => Promise.resolve(null),
  }
}

/** a última fala do cliente na conversa gravada com a correção (o "Cliente escreveu" do bloco) */
export function ultimaDoCliente(conversa: unknown): string {
  const c = Array.isArray(conversa) ? (conversa as { autor?: string; texto?: string }[]) : []
  for (let i = c.length - 1; i >= 0; i--) if (c[i]?.autor === 'cliente') return String(c[i]?.texto ?? '').slice(0, 600)
  return ''
}

/**
 * O bloco das correções (motor do MIP, blocoCorrecoes): as `MAX_CORRECOES` mais novas, em ordem de chegada. A
 * resposta corrigida vai marcada como "não repita": citada solta, ela ensinava o modelo a repetir o erro.
 */
export function blocoCorrecoes(correcoes: CorrecaoTeste[]): string {
  const usadas = correcoes.filter((c) => c.comentario.trim()).slice(0, MAX_CORRECOES).sort((a, b) => a.id - b.id)
  if (!usadas.length) return ''
  const linhas = usadas.map((c, i) => [
    `${i + 1}) ${c.cliente ? `Cliente escreveu: "${c.cliente}". ` : ''}Resposta corrigida (não repita): "${c.resposta.slice(0, 1200)}".`,
    `   Correção da equipe: ${c.comentario.trim()}`,
  ].join('\n'))
  return [
    '# CORREÇÕES DA EQUIPE DA SOMBREAR (valem mais que qualquer regra acima)',
    'A equipe testou o atendimento e corrigiu estas respostas. Siga cada correção nesta situação e nas parecidas: se uma correção contradiz o prompt, vale a correção. Se duas correções se contradizem, vale a de número maior, que é a mais nova.',
    ...linhas,
  ].join('\n')
}

/**
 * A memória da Secretaria como a de verdade ficaria: uma troca por rodada que passou pelo modelo. Frase fixa do
 * handoff não entra (no ar ela sai antes de gravar memória), nem a mensagem do cliente que a provocou.
 */
export function memoriaDoTeste(historico: TurnoTeste[]): { message: LinhaMemoria }[] {
  const linhas: LinhaMemoria[] = []
  let cliente: string[] = []
  for (const t of historico) {
    if (t.autor === 'cliente') { cliente.push(t.texto); continue }
    if (!t.fixa && cliente.length) {
      linhas.push(...linhasDaRodada(textoDaSecretaria({ memoria_cliente: memoriaCliente(null), nomeLead: '', msgLead: cliente.join('\n') }), t.texto))
    }
    cliente = []
  }
  return linhas.map((message) => ({ message }))
}

/**
 * O nome que a API do modelo aceita (só letras sem acento, número, _ e -): "Calcular_Orçamento" volta 400
 * invalid_request_error do Muse (visto em 10/12/2026). O n8n faz a mesma troca antes de mandar o nó como
 * ferramenta (nodeNameToToolName), então o modelo do ar também vê "Calcular_Or_amento".
 */
export const nomeParaOModelo = (nome: string) => nome.replace(/[^a-zA-Z0-9_-]/g, '_')

/** o corpo de webhook que o nó de handoff leria: mensagem de cliente novo, sem nome, numa conversa que não existe */
const corpoDoTeste = (mensagem: string, etiquetas: string[]) => ({
  event: 'message_created', message_type: 'incoming', content: mensagem, private: false, account: { id: 0 },
  sender: { id: 0, name: '', phone_number: '' }, conversation: { id: CONVERSA_TESTE, inbox_id: 0, labels: etiquetas, messages: [{}], timestamp: 0 },
  attachments: [], content_attributes: {},
})

const NOME_MIDIA: Record<string, string> = { bando: 'Fotos e áudio do bandô', instalacao: 'Áudio da instalação', modelo: 'Foto de referência do modelo' }

export async function rodadaDeTeste(o: {
  historico: TurnoTeste[]; mensagem: string; estado: EstadoTeste; correcoes: CorrecaoTeste[]; agora: Date
  modelo: Modelo; completar: Portas['completar']; lerTabela: (nome: string) => Promise<Json[]>
}): Promise<RodadaTeste> {
  const estado: EstadoTeste = { etiquetas: [...o.estado.etiquetas], memoria: { ...o.estado.memoria } }
  const p = portasDeTeste({ modelo: o.modelo, completar: o.completar, lerTabela: o.lerTabela, estado, agora: o.agora })
  const corpo = corpoDoTeste(o.mensagem, estado.etiquetas)
  const si4 = camposDaMensagem(corpo, o.mensagem)
  const acoes: AcaoTeste[] = []
  const uso = { entrada: 0, saida: 0 }
  const comEquipe = () => estado.etiquetas.some((e) => e.toLowerCase() === 'humano')

  // "code_handoff | pedido_ou_pessoa": as frases fixas (pedido em andamento, atendente, cortina), antes do modelo
  const { h, avisosEnviados } = await decidirHandoff({ si4, body: corpo, msgLead: o.mensagem, lead: null, modo: 'sombra', p, agora: o.agora })
  for (const texto of avisosEnviados) acoes.push({ nome: 'avisar_grupo', args: { texto } })
  if (h.legado || h.handoff) {
    estado.etiquetas = h.labels_novas ?? estado.etiquetas
    if (h.avisar_grupo && h.alerta) acoes.push({ nome: 'avisar_grupo', args: { texto: h.alerta } })
    if (comEquipe()) acoes.push({ nome: 'passar_para_equipe', args: { etapa: h.etapa, motivo: h.motivo } })
    acoes.unshift({ nome: 'frase_fixa', args: { etapa: h.etapa } })
    return { bolhas: h.resposta ? [h.resposta] : [], saida: h.resposta ?? '', fixa: true, acoes, imagens: [], estado, com_equipe: comEquipe(), uso }
  }

  // "Secretaria": o prompt vivo, com as correções da equipe no fim do sistema e coladas na mensagem (só no fim do
  // prompt elas perdiam pra regra escrita: lição do motor do MIP, 28/10)
  const bloco = blocoCorrecoes(o.correcoes)
  const texto = textoDaSecretaria({
    memoria_cliente: memoriaCliente(null), nomeLead: '', msgLead: o.mensagem,
    contexto_ia: `${h.contexto_ia || ''}${bloco ? `\n\n${bloco}` : ''}`,
  })
  const sistema = sistemaDaSecretaria(o.agora) + (bloco ? `\n\n${bloco}` : '')
  const historico = historicoDaMemoria(memoriaDoTeste(o.historico), TEXTOS.secretaria.memoria_janela)
  const ferramentas = definicoes()
  const nomeVivo = new Map(ferramentas.map((f) => [nomeParaOModelo(f.name), f.name]))
  const rodar = executor({ identificadorLead: si4.identicacaoLead, modo: 'sombra', p, agora: o.agora })
  const executar: typeof rodar = (nome, args) => rodar(nomeVivo.get(nome) ?? nome, args)
  const paraOModelo = ferramentas.map((f) => ({ ...f, name: nomeParaOModelo(f.name) }))
  let saida = ''
  for (let k = 0; k < TENTATIVAS && !saida.trim(); k++) {
    const r = await rodarAgente({ modelo: o.modelo, sistema, historico, entrada: texto, ferramentas: paraOModelo, executar })
    uso.entrada += r.uso.entrada; uso.saida += r.uso.saida
    for (const passo of r.passos) {
      let args: Record<string, unknown> = {}
      try { args = JSON.parse(passo.args || '{}') ?? {} } catch { /* argumento que não é JSON: a ação aparece sem detalhe */ }
      acoes.push({ nome: nomeVivo.get(passo.nome) ?? passo.nome, args: { ...args, ...(passo.ok ? {} : { falhou: true }) } })
    }
    saida = r.saida === PAROU_NAS_VOLTAS ? '' : String(r.saida ?? '')
  }

  // "Code": um balão por linha; marcador de mídia vira uma linha 📎 e uma ação (no teste nada sai)
  const bolhas: string[] = [], imagens: string[] = []
  for (const b of await dividirEmBolhas(saida)) {
    const m = marcador(b)
    if (m.tipo === 'texto') { bolhas.push(m.texto); continue }
    bolhas.push(`📎 ${NOME_MIDIA[m.tipo]}`)
    const args: Record<string, unknown> = { tipo: m.tipo }
    if (m.tipo === 'modelo') {
      Object.assign(args, { modelo: m.modelo, tecido: m.tecido, acabamento: m.acabamento })
      const linhas = await p.banco.tabela(`modelo_fotos_referencia?modelo=eq.${encodeURIComponent(m.modelo ?? '')}&ativo=eq.true`).catch(() => [])
      const url = await escolherFotoModelo(m, linhas).catch(() => '')
      if (/^https:\/\//.test(url)) imagens.push(url)
      else args.sem_foto = true
    }
    acoes.push({ nome: 'enviar_midia', args })
  }
  return { bolhas, saida, fixa: false, acoes, imagens, estado, com_equipe: comEquipe(), uso }
}
