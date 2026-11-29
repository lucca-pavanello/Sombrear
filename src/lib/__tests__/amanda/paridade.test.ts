/**
 * Paridade da Amanda em código com o workflow vivo do n8n (foto em amanda/n8n-vivo/).
 * Cada caso avalia a expressão ou roda o código do nó VIVO e compara com o porte, nos casos que já deram
 * problema (citação, interrupção, cortina, figurinha...) e em variações. Se um destes quebrar depois de uma foto
 * nova, o n8n mudou: portar a diferença, nunca "ajustar o teste".
 */
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { avaliar, setDoNo, no, corpo, CFG, RAIZ } from './apoio'
import { camposDaMensagem, conversaComCitacao, juntarRajada, memoriaCliente, textoDaSecretaria, temCitacao, renderizar, sistemaDaSecretaria } from '../../../../supabase/functions/_amanda/turno'
import * as midia from '../../../../supabase/functions/_amanda/midia'
import { marcador, dividirEmBolhas, EMBOLEI } from '../../../../supabase/functions/_amanda/bolhas'
import { pausaNoCelular, assinar, janelaAberta } from '../../../../supabase/functions/_amanda/meta'
import { economico, entradaDoRoteador, CALCULADORAS } from '../../../../supabase/functions/_amanda/orcamento'
import { definicoes } from '../../../../supabase/functions/_amanda/ferramentas'
import { rodarNo } from '../../../../supabase/functions/_amanda/rodar'
import { TEXTOS } from '../../../../supabase/functions/_amanda/vivo/textos'

describe('o gerado bate com a foto', () => {
  it('vivo/ (código dos nós e textos) é o que o gerador escreve hoje', () => {
    expect(() => execFileSync('node', [resolve(RAIZ, 'scripts/amanda/gerar-vivo.mjs'), '--conferir'], { stdio: 'pipe' })).not.toThrow()
  })
  it('a cópia do motor do MIP está em dia (sem o repo do MIP, só avisa)', () => {
    expect(() => execFileSync('node', [resolve(RAIZ, 'scripts/amanda/copiar-motor.mjs'), '--conferir'], { stdio: 'pipe' })).not.toThrow()
  })
  it('a foto não tem token, JWT nem telefone', () => {
    for (const f of readdirSync(resolve(RAIZ, 'amanda/n8n-vivo'))) {
      const t = readFileSync(resolve(RAIZ, 'amanda/n8n-vivo', f), 'utf8')
      expect(t, f).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./)
      expect(t, f).not.toMatch(/"(token|apikey)"\s*,\s*"value"\s*:\s*"(?!<removido>)[^"]{8,}/i)
      expect(t, f).not.toMatch(/\+?55\s?\(?\d{2}\)?\s?9\d{4}[-\s]?\d{4}/)
    }
  })
})

describe('turno da Secretaria', () => {
  const conversaViva = (body: any, buscada: any) => avaliar(setDoNo('setarInfo4', 'msg.conversa'), {
    dados: { Webhook3: { body }, ...(buscada === undefined ? {} : { 'http_citada | buscar_mensagens': buscada }) },
  })
  it.each([
    ['sem citação', corpo({ content: 'quero um rolô' }), undefined],
    ['citação achada, mensagem da IA', corpo({ content: 'esse aí', content_attributes: { in_reply_to: 5 } }), { payload: [{ id: 5, content: 'Rolô blackout fica R$ 300', message_type: 1 }] }],
    ['citação achada, dele mesmo', corpo({ content: 'isso', content_attributes: { in_reply_to: 6 } }), { payload: [{ id: 6, content: 'minha janela é 2x1', message_type: 0 }] }],
    ['citação não achada', corpo({ content: 'isso', content_attributes: { in_reply_to: 7 } }), { payload: [] }],
    ['busca não rodou', corpo({ content: 'isso', content_attributes: { in_reply_to: 7 } }), undefined],
    ['citação longa corta em 300', corpo({ content: 'e?', content_attributes: { in_reply_to: 8 } }), { data: [{ id: 8, content: 'x'.repeat(400), message_type: 1 }] }],
  ])('msg.conversa: %s', (_n, body, buscada) => {
    expect(conversaComCitacao(body, buscada ?? null)).toBe(conversaViva(body, buscada))
  })
  it('if_tem_citacao lê conversation.messages[0], não a raiz', () => {
    const cond = String(no('if_tem_citacao').parameters.conditions.conditions[0].leftValue)
    for (const b of [corpo(), corpo({ conversation: { messages: [{ content_attributes: { in_reply_to: 3 } }] } })]) {
      expect(temCitacao(b)).toBe(avaliar(cond, { json: { body: b } }) !== undefined)
    }
  })

  const leads = [
    null,
    { whatsapp: '5511900000000' },
    { whatsapp: '5511900000000', nome: 'Ana', status_lead: 'historico', modelo_interesse: 'Rolo', ambiente: 'Sala', tecido_cor: 'BK', medidas_coletadas: '2x1', ultimo_valor_cotado: '300', cidade: 'Rio Preto', timestamp_ultima_msg: '2026-11-20T10:00:00Z', resumo_conversa: 'r'.repeat(900) },
  ]
  it.each(leads.map((l, i) => [i, l]))('memoria_cliente, lead %s', (_i, lead) => {
    const vivo = avaliar(setDoNo('setarInfo', 'memoria_cliente'), { dados: lead ? { PuxarNumeroLead: lead } : {} })
    expect(memoriaCliente(lead as any)).toBe(vivo)
  })

  it.each([
    [['oi', 'quero orçamento'], null],
    [['ok'], JSON.stringify({ e: 'Oi! | Qual a medida?', r: 'E o tecido?' })],
    [['ok'], 'não é json'],
  ])('ConcatenaMsg %#', (msgs, interrompida) => {
    const vivo = avaliar(setDoNo('ConcatenaMsg', 'message'), { dados: { Get: { message: msgs }, redis_get_interrompida: { interrompida } } })
    expect(juntarRajada(msgs as string[], interrompida as string | null)).toBe(vivo)
  })

  it('o text da Secretaria é o modelo vivo com as 4 expressões', () => {
    const dados = { setarInfo: { memoria_cliente: 'MEM', msgLead: 'quero rolô' }, setarInfo4: { msg: { nomeLead: '  Ana ' } }, 'code_handoff | pedido_ou_pessoa': { contexto_ia: '\n---\nCTX' } }
    expect(textoDaSecretaria({ memoria_cliente: 'MEM', nomeLead: '  Ana ', msgLead: 'quero rolô', contexto_ia: '\n---\nCTX' }))
      .toBe(avaliar(String(no('Secretaria').parameters.text), { dados }))
    expect(textoDaSecretaria({ memoria_cliente: 'MEM', nomeLead: '', msgLead: 'x' })).toContain('(sem nome)')
  })
  it('o prompt da Secretaria troca a data por extenso no fuso de São Paulo e não sobra expressão', () => {
    const s = sistemaDaSecretaria(new Date('2026-11-28T15:30:00Z'))
    expect(s).toContain('Saturday, 28/11/2026 12:30')
    expect(s).not.toMatch(/\{\{/)
    expect(s.startsWith('=')).toBe(false)
    expect(s).toContain('Você é a **Amanda**')
  })
  it('expressão nova no prompt lança (paridade refeita antes de ligar)', () => {
    expect(() => renderizar('=oi {{ $json.coisa }}', new Date(), 'x')).toThrow(/não conhece/)
    expect(renderizar('sem igual {{ $now }}', new Date(), 'x')).toBe('sem igual {{ $now }}')
  })
  it('setarInfo4 copia os campos do webhook', () => {
    const b = corpo({ attachments: [{ file_type: 'image', data_url: 'https://x/y.jpg' }] })
    const si4 = camposDaMensagem(b, 'oi')
    expect(si4.identicacaoLead).toBe(avaliar(setDoNo('setarInfo4', 'msg.identicacaoLead'), { dados: { Webhook3: { body: b } } }))
    expect(si4.media).toBe('image')
    expect(si4.urlMedia).toBe('https://x/y.jpg')
    expect(si4.id_conversa).toBe(900)
  })
})

describe('mídia (Switch3 e os set*)', () => {
  const regras = no('Switch3').parameters.rules.values as any[]
  const chaves = regras.map((r) => r.outputKey)
  it('as saídas do Switch3 vivo são as que a rota conhece, na mesma ordem', () => {
    expect(chaves).toEqual(['audioTranscrito', 'texto', 'imagem', 'figurinha', 'video'])
  })
  it.each([
    ['audio', 'oi', 'audioTranscrito'], ['', 'oi', 'texto'], [undefined, 'oi', 'texto'], ['image', '', 'imagem'], ['image', 'legenda', 'imagem'],
    ['file', '', 'figurinha'], ['video', '', 'video'], ['location', '', 'extra'], [undefined, '', 'extra'],
  ])('media=%s conversa=%s → %s', (media, conversa, esperado) => {
    expect(midia.rota({ media, conversa } as any)).toBe(esperado)
  })
  const si4 = (conversa: string) => ({ setarInfo4: { msg: { conversa } } })
  it.each([[undefined], [''], ['transcrição ok']])('setarAudio %#', (t) => {
    expect(midia.textoAudio(t as any)).toBe(avaliar(setDoNo('setarAudio', 'msg'), { dados: { transcreverAudio: { text: t } } }))
  })
  it.each([['desc', ''], ['desc', ' legenda '], ['', 'leg'], [undefined, '']])('setarImg1 %#', (d, leg) => {
    expect(midia.textoImagem(d as any, leg)).toBe(avaliar(setDoNo('setarImg1', 'msg'), { json: { output: d }, dados: si4(leg) }))
  })
  it.each([['  conteúdo  '], [''], [undefined]])('setarDoc %#', (t) => {
    expect(midia.textoDoc(t as any)).toBe(avaliar(setDoNo('setarDoc', 'msg'), { json: { texto: t } }))
  })
  it('setarDocGrande, setarDocOutro, setarVideoGrande, setarOutro', () => {
    expect(midia.TEXTO_DOC_GRANDE).toBe(avaliar(setDoNo('setarDocGrande', 'msg')))
    expect(midia.TEXTO_VIDEO_GRANDE).toBe(avaliar(setDoNo('setarVideoGrande', 'msg')))
    for (const ext of ['docx', '', undefined]) expect(midia.textoDocOutro(ext as any)).toBe(avaliar(setDoNo('setarDocOutro', 'msg'), { json: { ext } }))
    for (const c of ['', 'rua x', '  ']) expect(midia.textoOutro(c)).toBe(avaliar(setDoNo('setarOutro | midia_nao_suportada', 'msg'), { dados: si4(c) }))
  })
  it.each([['desc', ''], ['', 'leg'], ['d', 'l']])('setarVideo %#', (t, leg) => {
    expect(midia.textoVideo(t, leg)).toBe(avaliar(setDoNo('setarVideo', 'msg'), { json: { texto: t }, dados: si4(leg) }))
  })
  it('o corpo da leitura de imagem é o do nó vivo, com o arquivo no lugar', () => {
    const c = midia.corpoComArquivo(TEXTOS.midia.imagem, 'image/png', 'QUJD') as any
    expect(c.model).toBe('muse-spark-1.3-contributor')
    expect(c.messages[1].content[1].image_url.url).toBe('data:image/png;base64,QUJD')
    expect(c.messages[0].content).toContain('O cliente enviou uma imagem do tipo')
  })
})

describe('bolhas', () => {
  it.each([
    ['Oi!\nQual a medida?'],
    ['**Oi**\n- item\n# título'],
    ['Antes\n*ORÇAMENTO - Ana*\nRolô 1,40 x 1,60\n*Total:* R$ 300\n984 📍\nDepois'],
    ['ORÇAMENTO\nlinha\n984 📍'],
    [''],
    ['linha com \\n escapado'],
  ])('o nó Code vivo divide %#', async (saida) => {
    const bolhas = await dividirEmBolhas(saida)
    expect(bolhas.length).toBeGreaterThan(0)
    if (!saida) expect(bolhas).toEqual([EMBOLEI])
  })
  it('o bloco do ORÇAMENTO sai inteiro numa bolha', async () => {
    const b = await dividirEmBolhas('Segue:\n*ORÇAMENTO - Ana*\nRolô\nR$ 300\n984 📍\nQuer fechar?')
    expect(b).toEqual(['Segue:', '*ORÇAMENTO - Ana*\nRolô\nR$ 300\n984 📍', 'Quer fechar?'])
  })
  it.each([['[MIDIA_MODELO:Rolo:Blackout:Bando Branco]'], ['[MIDIA_MODELO:Rolo::]'], ['  [MIDIA_MODELO:Double:Tela:]  ']])('MIDIA_MODELO igual ao code_midia_modelo | extrair %#', async (b) => {
    const [vivo] = await rodarNo('agente::code_midia_modelo | extrair', { dados: { 'Loop Over Items': { output: b } } })
    const m = marcador(b) as any
    expect({ modelo: m.modelo, tecido: m.tecido, acabamento: m.acabamento }).toEqual(vivo)
  })
  it('os marcadores na ordem dos Ifs do loop', () => {
    expect(marcador(' [MIDIA_BANDO] ').tipo).toBe('bando')
    expect(marcador('[MIDIA_INSTALACAO]').tipo).toBe('instalacao')
    expect(marcador('[MIDIA_BANDO] e mais').tipo).toBe('texto')
    // os Ifs vivos comparam com o texto exato
    expect(no('if_midia_bando | detectar_marcador').parameters.conditions.conditions[0].rightValue).toBe('[MIDIA_BANDO]')
    expect(no('if_midia_instalacao | detectar_marcador').parameters.conditions.conditions[0].rightValue).toBe('[MIDIA_INSTALACAO]')
  })
})

describe('Meta e coexistência', () => {
  const b = (extra: any) => corpo({ message_type: 'outgoing', ...extra })
  it.each([
    ['celular (source_id), sem humano', b({ source_id: 'wamid.1', sender: { id: 3 } })],
    ['a própria IA (usuário 5)', b({ source_id: 'x', sender: { id: 5 } })],
    ['com autor (dash)', b({ source_id: 'x', sender: { id: 3 }, content_attributes: { autor: 'equipe' } })],
    ['sem source_id (API)', b({ sender: { id: 3 } })],
    ['já com humano', b({ source_id: 'x', sender: { id: 3 }, conversation: { labels: ['humano'] } })],
    ['tira as de espera', b({ source_id: 'x', sender: { id: 3 }, conversation: { labels: ['aguardando-nome', 'vip'] } })],
    ['nota privada', b({ source_id: 'x', private: true, sender: { id: 3 } })],
  ])('pausa no celular = code_equipe_celular vivo na Uazapi: %s', async (_n, body) => {
    const vivo = await rodarNo('agente::code_equipe_celular | etiqueta', { dados: { Webhook3: { body } } })
    const porte = pausaNoCelular(CFG, body)
    expect(porte ? [{ conta: String(porte.conta), conversa: String(porte.conversa), labels_novas: porte.etiquetas }] : []).toEqual(vivo)
  })
  it('na Meta o eco do celular vem com external_echo, sem source_id', () => {
    const p = pausaNoCelular(CFG, b({ sender: { id: 3 }, content_attributes: { external_echo: true }, conversation: { inbox_id: 40 } }))
    expect(p?.etiquetas).toEqual(['humano'])
  })
  it('assinatura só na caixa da Meta, uma vez', () => {
    expect(assinar(CFG, 40, 'Oi!')).toBe('*Amanda*\nOi!')
    expect(assinar(CFG, 40, '*Amanda*\nOi!')).toBe('*Amanda*\nOi!')
    expect(assinar(CFG, 5, 'Oi!')).toBe('Oi!')
  })
  it('janela de 24 h: can_reply falso fecha só na Meta', () => {
    expect(janelaAberta(CFG, 40, { can_reply: false })).toBe(false)
    expect(janelaAberta(CFG, 40, { can_reply: true })).toBe(true)
    expect(janelaAberta(CFG, 40, null)).toBe(false) // sem conseguir ler o can_reply na Meta, não arrisca
    expect(janelaAberta(CFG, 5, { can_reply: false })).toBe(true)
  })
})

describe('ferramentas e roteador', () => {
  it('as 5 ferramentas vivas, com os parâmetros do $fromAI', () => {
    const d = definicoes()
    expect(d.map((x) => x.name).sort()).toEqual(['Calcular_Orçamento', 'Catalogo_Sombrear', 'Consultor_Ambientes', 'quebra_objecoes', 'sobreEmpresa'])
    const calc = d.find((x) => x.name === 'Calcular_Orçamento')!
    expect(Object.keys((calc.parameters as any).properties).sort()).toEqual(['acabamento', 'altura', 'ambiente', 'cor_ferragem', 'cortina_colocacao', 'cortina_forro', 'cortina_franzido', 'cortina_porta', 'cortina_suporte', 'cortina_tipo', 'largura', 'medida_final', 'modelo', 'quantidade', 'tecido'])
    expect((calc.parameters as any).properties.quantidade.type).toBe('number')
    expect(calc.description).toContain('TRAVA OBRIGATORIA')
  })
  it('o toolWorkflow vivo manda Client = identificador do lead', () => {
    const v = no('Calcular_Orçamento').parameters.workflowInputs.value.Client
    expect(avaliar(v, { dados: { setarInfo: { identificadorLead: '55119@s.whatsapp.net' } } })).toBe(entradaDoRoteador({}, '55119@s.whatsapp.net').Client)
  })
  const cond = no('if_economico | detectar_gatilho', 'sub-roteador-de-orcamentos').parameters.conditions
  const vivoEco = (json: any) => {
    const [c1, c2] = cond.conditions
    const v1 = String(avaliar(c1.leftValue, { json }) ?? '')
    const rx = new RegExp(c1.rightValue.slice(1, c1.rightValue.lastIndexOf('/')), 'i')
    const v2 = avaliar(c2.leftValue, { json })
    return rx.test(v1) || v2 === undefined || v2 === null || v2 === ''
  }
  it.each([['Rolo', 'MAIS BARATO'], ['Rolo', 'BK BRANCO'], ['Rolo', ''], ['Cortina', ''], ['Double', 'tanto faz'], ['PV', 'Não sei'], ['Rolo', undefined]])('if_economico %s/%s', (Modelo, Tecido) => {
    expect(economico({ Modelo, Tecido })).toBe(vivoEco({ Modelo, Tecido }))
  })
  it('o Switch do roteador liga cada Modelo a uma calculadora da foto', () => {
    expect(Object.keys(CALCULADORAS).sort()).toEqual(['Cortina', 'Double', 'PH 50', 'PH Aluminio', 'PV', 'Romana', 'Rolo', 'Rolo Motorizada'].sort())
  })
})
