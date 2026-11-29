// A Amanda em código: o workflow "Amanda | Agente principal" (X4m4xyhiekL36m8h) em duas partes, como o motor do MIP.
//  - entrada (webhook do Chatwoot): filtra, observa, lê a mídia, cria o lead e empilha a mensagem. A casca espera
//    a junção (25 s, o "Wait") e chama a resposta numa invocação nova;
//  - resposta: só a última mensagem da rajada segue; trava o telefone, junta a rajada, roda o handoff, a Secretaria
//    e as ferramentas, envia as bolhas (4 s entre elas, interrompe se o cliente escrever) e roda o extrator do CRM.
// Modo (amanda_controle.modo, lido a cada mensagem): `desligado` não faz nada; `sombra` faz tudo menos o que o
// cliente ou o CRM veriam (não envia, não grava memória nem CRM, não avisa) e guarda em amanda_execucoes o que
// responderia; `ativo` responde.
import { rodarAgente, historicoDaMemoria, linhasDaRodada, PAROU_NAS_VOLTAS } from '../_motor/laco.ts'
import { TEXTOS } from './vivo/textos.ts'
import { rodarNo, type Json } from './rodar.ts'
import { camposDaMensagem, conversaComCitacao, juntarRajada, memoriaCliente, sistemaDaSecretaria, temCitacao, textoDaSecretaria, type Si4 } from './turno.ts'
import { decidirHandoff, type Handoff } from './handoff.ts'
import { textoDaMensagem } from './midia.ts'
import { definicoes, executor } from './ferramentas.ts'
import { dividirEmBolhas, escolherFotoModelo, estadoInterrompido, marcador } from './bolhas.ts'
import { extrator } from './crm.ts'
import { assinar, janelaAberta, pausaNoCelular } from './meta.ts'
import type { Config, CorpoWebhook, ModoAmanda, Portas } from './tipos.ts'

export type Continuacao = { id: number; leadAntes: Json | null }
export type Resultado = { status: string; continuar?: Continuacao; bolhas?: string[]; enviadas?: number; interrompida?: boolean; handoff?: Handoff; motivo?: string }

/** a trava do telefone (uma resposta por vez por cliente) e quanto esperar por ela */
export const TRAVA_SEGUNDOS = 300
export const ESPERA_TRAVA_MS = 2000
/** "if_vazio | retry_stella": a Secretaria roda até 3 vezes enquanto a resposta vier vazia */
export const TENTATIVAS = 3
/** a interrupção guardada vale 15 min (o TTL de 900 s do "redis_set_interrompida") */
export const VALIDADE_INTERRUPCAO_MS = 900 * 1000
export const JANELA_MEMORIA: number = TEXTOS.secretaria.memoria_janela
/** as fotos e o áudio fixos do bucket stella-midia ("http_baixar | *") */
/** a caixa da Uazapi da loja: é do n8n enquanto ele atender, e a Amanda em código nunca responde nela */
export const CAIXA_DO_N8N = 5
/** só responde caixa da Meta listada nas duas variáveis, e nunca a do n8n (mesmo que alguém a ponha no env) */
export const caixaAtendida = (cfg: Config, inbox: number) =>
  inbox !== CAIXA_DO_N8N && cfg.caixas.includes(inbox) && cfg.caixasMeta.includes(inbox)
export const MIDIA_FIXA = { bando: ['bando1.jpg', 'bando2.jpg', 'bando_audio.ogg'], instalacao: ['instalacao_audio.ogg'] }

const temEtiqueta = (b: CorpoWebhook, e: string) => ((b.conversation?.labels || []) as unknown[]).map(String).some((l) => l.toLowerCase() === e)

/** "error_trigger | falha_agente" → "whatsapp | alerta_falha_agente", sem o número da execução do n8n */
export function textoDoAlerta(etapa: string, erro: string, execucao: string): string {
  return `🚨 *FALHA — Agente IA Sombrear (Amanda)*\n———————————————\n\n❌ *Node:* ${etapa}\n💬 *Erro:* ${erro}\n\n🔢 *Execução:* #${execucao}\n\n⚠️ Um cliente pode ter ficado sem resposta — verificar a conversa no Chatwoot.`
}

/** "code_observador | com a equipe" → "Postgres | CRM segue vivo" (só no ativo: na sombra quem grava é o n8n) */
async function observar(body: CorpoWebhook, ativo: boolean, p: Portas): Promise<void> {
  if (!ativo) return
  const [o] = await rodarNo('agente::code_observador | com a equipe', { dados: { Webhook3: { body } }, agora: p.agora() })
  if (o) await p.banco.crmSegueVivo(o as never)
}

/** "if_falha_envio | resgate": mensagem da IA que não saiu ("could not be sent") é reenviada uma vez, 12 s depois */
export async function resgatar(body: CorpoWebhook, cfg: Config, p: Portas): Promise<number> {
  await p.esperar(12_000)
  const conta = Number(body.account?.id), conversa = Number(body.conversation?.id)
  const chave = `resgate:${conversa}`
  const ja = ((await p.banco.estado.ler(chave))?.valor ?? []) as string[]
  // na Meta com a janela fechada o reenvio falharia de novo, ganharia outro id e voltaria aqui a cada ~12 s
  const conv = await p.chatwoot.conversa(conta, conversa).catch(() => null)
  if (!janelaAberta(cfg, Number(body.conversation?.inbox_id ?? body.inbox?.id), conv)) return 0
  // o que já é reenvio (content_attributes.resgate) não se reenvia de novo: um resgate só, nunca em cadeia
  const msgs = ((await p.chatwoot.mensagens(conta, conversa)) ?? []).filter((m) => !((m as Json)?.content_attributes as Json | undefined)?.resgate)
  const falhadas = await rodarNo('agente::code_achar_falhadas', {
    entrada: [{ payload: msgs }], dados: { redis_resgatadas_ler: { resgatadas: ja }, Webhook3: { body } }, agora: p.agora(),
  })
  for (const f of falhadas) {
    await p.chatwoot.enviarTexto(conta, conversa, String(f.content), { autor: cfg.autor, resgate: true })
    ja.push(String(f.msg_id))
    await p.banco.estado.gravar(chave, ja)
  }
  return falhadas.length
}

const semJanela = (conv: Json | null, o: string) =>
  conv ? `fora da janela de 24 h da Meta: ${o} não saiu` : `não consegui conferir a janela de 24 h no Chatwoot: ${o} não saiu`

export async function entrada(body: CorpoWebhook, cfg: Config, p: Portas): Promise<Resultado> {
  const modo = await p.banco.modo()
  if (modo === 'desligado') return { status: 'desligado' }
  const ativo = modo === 'ativo'
  if (body.event && body.event !== 'message_created') return { status: 'ignorada', motivo: 'evento' }
  const inbox = Number(body.conversation?.inbox_id ?? body.inbox?.id)
  if (!caixaAtendida(cfg, inbox)) return { status: 'ignorada', motivo: 'caixa' }

  if (String(body.content ?? '').toLowerCase().includes('could not be sent') && ativo) {
    await resgatar(body, cfg, p).catch((e) => p.avisos.alerta(textoDoAlerta('resgate', (e as Error).message, '-')).catch(() => false))
  }
  // "Switch1": saída (equipe, IA, disparo) → observador e pausa no celular; etiqueta humano → observador
  if (body.message_type === 'outgoing') {
    const pausa = pausaNoCelular(cfg, body)
    if (pausa && ativo) {
      const ok = await p.chatwoot.etiquetar(pausa.conta, pausa.conversa, pausa.etiquetas)
      if (!ok) await p.avisos.alerta(`🚨 Amanda: a equipe respondeu pelo celular na conversa ${pausa.conversa}, mas não consegui pôr a etiqueta humano. A IA pode falar por cima.`).catch(() => false)
    }
    await observar(body, ativo, p)
    return { status: pausa ? 'equipe_no_celular' : 'saida' }
  }
  if (temEtiqueta(body, 'humano')) { await observar(body, ativo, p); return { status: 'com_a_equipe' } }
  // divergência de propósito: o fallback do Switch1 do n8n deixa passar evento de atividade; aqui só mensagem do cliente
  if (body.message_type !== 'incoming' || body.private === true) return { status: 'ignorada', motivo: 'tipo' }
  // "Postgres | modo da IA" → "if_ia_responde"
  if ((await p.banco.iaResponde()) === '0') { await observar(body, ativo, p); return { status: 'ia_observando' } }

  const conta = Number(body.account?.id), conversa = Number(body.conversation?.id)
  const buscada = temCitacao(body) ? await p.chatwoot.mensagens(conta, conversa).then((m) => (m ? { payload: m } as Json : null)).catch(() => null) : null
  const si4 = camposDaMensagem(body, conversaComCitacao(body, buscada))
  const whatsapp = String(si4.numberLead || '').replace('+', '')
  if (!whatsapp) return { status: 'ignorada', motivo: 'sem telefone' }
  // "PuxarNumeroLead" → "Switch4": reativa o histórico ou cria o lead
  const lead = await p.banco.lead(whatsapp)
  if (ativo) {
    if (lead) await p.banco.reativarHistorico(whatsapp).catch(() => {})
    else await p.banco.criarLead(camposDoLeadNovo(si4, p.agora())).catch(() => {})
  }
  const texto = await textoDaMensagem(si4, body, p)
  // sem id do Chatwoot, um id próprio: 'undefined' faria toda mensagem sem id parecer repetida
  const mensagemId = body.id === undefined || body.id === null || body.id === '' ? 'sem-id:' + p.novoId() : String(body.id)
  const id = await p.banco.entrada.empilhar({ mensagemId, conversa, telefone: whatsapp, conteudo: texto })
  if (id === null) return { status: 'repetida' }
  return { status: 'empilhada', continuar: { id, leadAntes: lead } }
}

/** "CriarUsuario": a data no formato do n8n (dd-MM-yyyy, no fuso dele, -05:00) */
export function camposDoLeadNovo(si4: Si4, agora: Date): Json {
  const d = new Date(agora.getTime() - 5 * 3600 * 1000)
  const p2 = (n: number) => String(n).padStart(2, '0')
  return {
    inicio_atendimento: `${p2(d.getUTCDate())}-${p2(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`,
    whatsapp: String(si4.numberLead).replace('+', ''), identificador_usuario: si4.identicacaoLead,
    id_conta_chatwoot: si4.id_conta, id_conversa_chatwoot: si4.id_conversa, id_lead_chatwoot: si4.id_Lead,
    status_lead: '1', inbox_id_chatwoot: si4.inbox_id,
  }
}

export async function resposta(corpo: CorpoWebhook, c: Continuacao, cfg: Config, p: Portas): Promise<Resultado> {
  const modo: ModoAmanda = await p.banco.modo()
  if (modo === 'desligado') return { status: 'desligado' }
  const ativo = modo === 'ativo'
  const si4 = camposDaMensagem(corpo, String(corpo.content ?? ''))
  const whatsapp = String(si4.numberLead || '').replace('+', '')
  const conta = si4.id_conta, conversa = si4.id_conversa, inbox = si4.inbox_id
  const exec = p.novoId()
  for (;;) {
    if ((await p.banco.entrada.ultimaPendente(whatsapp)) !== c.id) return { status: 'nao_sou_a_ultima' }
    if (await p.banco.trava.pegar(whatsapp, exec, TRAVA_SEGUNDOS)) break
    await p.esperar(ESPERA_TRAVA_MS)
  }
  let etapa = 'junção'
  let soltou = false
  const soltar = async () => { if (!soltou) { soltou = true; await p.banco.trava.soltar(whatsapp, exec).catch(() => {}) } }
  try {
    const agora = p.agora()
    await p.banco.execucao.abrir({ id: exec, modo, telefone: whatsapp, conversa })
    const pilha = await p.banco.entrada.consumir(whatsapp, c.id, exec)
    const chaveInt = `interrompida:${si4.numberLead}`
    const salvo = await p.banco.estado.ler(chaveInt)
    const interrompida = salvo && agora.getTime() - new Date(salvo.em).getTime() < VALIDADE_INTERRUPCAO_MS ? String(salvo.valor) : null
    const msgLead = juntarRajada(pilha, interrompida)
    if (salvo) await p.banco.estado.apagar(chaveInt)

    etapa = 'code_handoff | pedido_ou_pessoa'
    const { h } = await decidirHandoff({ si4, body: corpo, msgLead, lead: c.leadAntes, modo, p, agora })
    if (h.legado || h.handoff) {
      if (ativo) {
        etapa = 'http_chatwoot | resposta_handoff'
        if (h.handoff && h.resposta) {
          const conv = await p.chatwoot.conversa(conta, conversa).catch(() => null)
          if (!janelaAberta(cfg, inbox, conv)) throw new Error(semJanela(conv, 'a frase do handoff'))
          await p.chatwoot.enviarTexto(conta, conversa, assinar(cfg, inbox, h.resposta), { autor: cfg.autor })
        }
        await p.chatwoot.etiquetar(conta, conversa, h.labels_novas)
        if (h.avisar_grupo && h.alerta) await p.avisos.grupo(h.alerta, h.legado ? 'handoff | cliente de antes da IA' : 'handoff | ' + h.etapa)
      }
      await p.banco.execucao.fechar(exec, { status: 'handoff', entrada: msgLead, resposta: h.resposta, handoff: h as unknown as Json, bolhas: h.resposta ? [h.resposta] : [], enviadas: ativo && h.resposta ? 1 : 0 })
      return { status: 'handoff', handoff: h }
    }

    etapa = 'Secretaria'
    const texto = textoDaSecretaria({ memoria_cliente: memoriaCliente(c.leadAntes), nomeLead: si4.nomeLead, msgLead, contexto_ia: h.contexto_ia })
    const historico = historicoDaMemoria(await p.banco.memoria.ler(si4.identicacaoLead), JANELA_MEMORIA)
    const executar = executor({ identificadorLead: si4.identicacaoLead, modo, p, agora })
    let saida = '', passos: unknown[] = [], tokens = { entrada: 0, saida: 0 }
    for (let k = 0; k < TENTATIVAS && !saida.trim(); k++) {
      const r = await rodarAgente({ modelo: p.modelo, sistema: sistemaDaSecretaria(agora), historico, entrada: texto, ferramentas: definicoes(), executar })
      passos = passos.concat(r.passos)
      tokens = { entrada: tokens.entrada + r.uso.entrada, saida: tokens.saida + r.uso.saida }
      // divergência de propósito: no n8n o "Agent stopped due to max iterations." iria pro cliente
      saida = r.saida === PAROU_NAS_VOLTAS ? '' : String(r.saida ?? '')
    }
    // a janela antes da memória: resposta que não sai não entra no histórico
    const conv = ativo ? await p.chatwoot.conversa(conta, conversa).catch(() => null) : null
    if (ativo && !janelaAberta(cfg, inbox, conv)) throw new Error(semJanela(conv, 'a resposta'))
    if (ativo) await p.banco.memoria.gravar(si4.identicacaoLead, linhasDaRodada(texto, saida))

    etapa = 'Code'
    const bolhas = await dividirEmBolhas(saida)
    const enviadas: string[] = []
    let interrompidaAgora = false, saiu = 0
    for (let i = 0; i < bolhas.length; i++) {
      // "redis_checar | buffer" → "if_interrompido": o cliente escreveu de novo, o resto fica pra próxima rodada
      if (await p.banco.entrada.temPendente(whatsapp)) {
        interrompidaAgora = true
        if (ativo) await p.banco.estado.gravar(chaveInt, await estadoInterrompido(bolhas, enviadas))
        break
      }
      if (!ativo) continue
      etapa = 'envio da bolha ' + (i + 1)
      const m = marcador(bolhas[i])
      if (m.tipo === 'texto') {
        await p.chatwoot.enviarTexto(conta, conversa, assinar(cfg, inbox, m.texto), { autor: cfg.autor })
        enviadas.push(m.texto)
        saiu++
      } else if (m.tipo === 'bando' || m.tipo === 'instalacao') {
        const nomes = MIDIA_FIXA[m.tipo === 'bando' ? 'bando' : 'instalacao']
        for (let j = 0; j < nomes.length; j++) {
          const a = await p.midiaFixa(nomes[j])
          if (!a) throw new Error(`mídia fixa não encontrada: ${nomes[j]}`)
          await p.chatwoot.enviarArquivo(conta, conversa, a)
          if (j < nomes.length - 1) await p.esperar(cfg.esperas.antiCorrida * 1000)
        }
        saiu++
      } else {
        const linhas = await p.banco.tabela(`modelo_fotos_referencia?modelo=eq.${encodeURIComponent(m.modelo ?? '')}&ativo=eq.true`).catch(() => [])
        const url = await escolherFotoModelo(m, linhas)
        if (url) {
          const a = await p.chatwoot.baixar(url)
          if (!a) throw new Error('foto do modelo não baixou')
          await p.chatwoot.enviarArquivo(conta, conversa, a)
          await p.banco.atualizarLead(`id_conversa_chatwoot=eq.${conversa}`, { recebeu_foto_modelo: true }).catch(() => {})
          saiu++
        }
      }
      if (i < bolhas.length - 1) await p.esperar(cfg.esperas.entreBolhas * 1000)
    }
    await p.banco.execucao.fechar(exec, {
      status: ativo ? 'respondida' : 'sombra', entrada: texto, resposta: saida, bolhas, enviadas: saiu, interrompida: interrompidaAgora,
      ferramentas: passos, tokens_entrada: tokens.entrada, tokens_saida: tokens.saida,
    })
    await soltar()
    // "Loop Over Items" (done) → "crm": o extrator roda depois de enviar, só no ativo
    if (ativo) {
      // o cliente já recebeu a resposta: falha do extrator vira alerta, não muda o status da execução
      await extrator({ identificadorLead: si4.identicacaoLead, numberLead: String(si4.numberLead), p, agora, chatwootUrl: cfg.chatwootPainel })
        .catch((e) => p.avisos.alerta(textoDoAlerta('crm', (e as Error).message, exec)).catch(() => false))
    }
    return { status: ativo ? 'respondida' : 'sombra', bolhas, enviadas: saiu, interrompida: interrompidaAgora }
  } catch (err) {
    const msg = (err as Error).message
    await p.banco.execucao.fechar(exec, { status: 'erro', erro: `${etapa}: ${msg}` }).catch(() => {})
    if (ativo) await p.avisos.alerta(textoDoAlerta(etapa, msg, exec)).catch(() => false)
    return { status: 'erro', motivo: `${etapa}: ${msg}` }
  } finally {
    await soltar()
  }
}
