// Copiado do CRM da MIP (plataforma/crm/app/src/lib/errosMeta.ts) em 28/11/2026, sem mudança.
/**
 * O erro que a Meta devolve no envio pelo WhatsApp (API oficial), em português e com o porquê.
 * Chega cru no espelho ("131049: This message was not delivered...", "(#132000) Number of parameters...")
 * e aparecia assim no chat e no Disparo. Pedido do Léo em 23/11/2026: traduzir todos e deixar claro de
 * onde vem a recusa (Meta, contato, conta da empresa na Meta ou modelo), pra equipe do cliente não achar
 * que é falha do CRM.
 *
 * Códigos da documentação de erros da WhatsApp Cloud API. O código é lido do texto como no
 * `codigoMetaDe` da Central (plataforma/central/supabase/functions/_shared/erros-meta.ts).
 */

/** de onde vem a recusa */
export type OrigemErroMeta = 'meta' | 'contato' | 'conta' | 'modelo' | 'instavel' | 'nao_oficial'

export interface ErroMeta {
  /** o código da Meta, quando veio */
  codigo: number | null
  /** curto, pra caber depois de "Não foi entregue:" */
  titulo: string
  /** uma ou duas frases: o que aconteceu e o que fazer */
  explicacao: string
  origem: OrigemErroMeta
  /** o texto como a Meta mandou, pro suporte */
  original: string
}

export const ROTULO_ORIGEM: Record<OrigemErroMeta, string> = {
  meta: 'Decisão da Meta',
  contato: 'Do lado do contato',
  conta: 'Conta da empresa na Meta',
  modelo: 'Modelo de mensagem',
  instavel: 'Instabilidade da Meta',
  nao_oficial: 'Conexão do número não oficial',
}

type Item = Omit<ErroMeta, 'codigo' | 'original'>
const e = (origem: OrigemErroMeta, titulo: string, explicacao: string): Item => ({ origem, titulo, explicacao })

const CODIGOS: Record<number, Item> = {
  // acesso e permissão da conta
  0: e('conta', 'acesso da conta na Meta recusado', 'A Meta não aceitou o acesso da conta do WhatsApp. Quem é administrador no Gerenciador de Negócios da Meta precisa reconectar o número.'),
  3: e('conta', 'conta sem permissão pra esse envio', 'O app ligado ao número não tem a permissão que a Meta exige para este tipo de envio. Quem administra a conta na Meta precisa liberar.'),
  10: e('conta', 'permissão negada pela Meta', 'A Meta negou a permissão de envio para esta conta. Quem administra a conta no Gerenciador de Negócios precisa revisar as permissões.'),
  190: e('conta', 'acesso da conta expirou', 'O acesso que liga o número à Meta expirou ou foi trocado. Quem é administrador da conta precisa reconectar o WhatsApp.'),
  200: e('conta', 'permissão negada pela Meta', 'A Meta negou a permissão de envio para esta conta. Quem administra a conta no Gerenciador de Negócios precisa revisar as permissões.'),
  // limites de volume
  4: e('meta', 'limite de envios da Meta', 'A Meta limitou a quantidade de envios num curto período. Espere alguns minutos e mande de novo.'),
  80007: e('meta', 'limite de envios da conta', 'A conta passou do limite de envios que a Meta permite por hora. Espere um pouco e mande de novo.'),
  130429: e('meta', 'limite de velocidade da Meta', 'Muitos envios ao mesmo tempo para o limite atual do número na Meta. A mensagem pode ser mandada de novo em alguns minutos.'),
  131048: e('meta', 'envios limitados por denúncias', 'A Meta limitou os envios deste número porque muitas pessoas bloquearam ou denunciaram mensagens recentes. O limite cai sozinho com o tempo; vale rever o volume e o texto das mensagens.'),
  131056: e('meta', 'muitas mensagens pra mesma pessoa', 'A Meta segura mensagens demais em sequência para o mesmo contato. Espere um pouco antes de mandar de novo.'),
  // política e bloqueio
  368: e('meta', 'número bloqueado temporariamente', 'A Meta bloqueou os envios deste número por um tempo, por violação das políticas do WhatsApp. O bloqueio é da Meta e aparece no Gerenciador do WhatsApp.'),
  130497: e('meta', 'envio proibido para esse país', 'A Meta não permite que esta conta mande mensagens para números deste país.'),
  131031: e('conta', 'conta bloqueada pela Meta', 'A Meta bloqueou a conta do WhatsApp da empresa (política, verificação ou pagamento). Só a Meta desbloqueia; o motivo aparece no Gerenciador do WhatsApp.'),
  // pagamento
  131042: e('conta', 'pagamento pendente na Meta', 'A conta do WhatsApp na Meta está sem forma de pagamento válida ou com cobrança pendente. Quem é administrador precisa regularizar no Gerenciador de Negócios da Meta; até lá, a Meta não entrega modelos.'),
  // o contato
  130472: e('meta', 'Meta não entregou (teste da Meta)', 'O número do contato está num teste interno da Meta que segura mensagens de marketing. Não é bloqueio do contato nem falha do sistema; outro modelo ou outro dia costuma passar.'),
  131021: e('contato', 'contato é o próprio número', 'A mensagem foi para o mesmo número que está mandando.'),
  131026: e('contato', 'contato sem WhatsApp ou sem receber', 'A Meta não conseguiu entregar: o número não tem WhatsApp, o aplicativo dele está desatualizado, ele não aceitou os termos novos do WhatsApp ou bloqueou a empresa.'),
  131047: e('meta', 'mais de 24 h desde a última mensagem dele', 'Passaram mais de 24 horas desde a última mensagem do contato. Pela regra da Meta, só modelo aprovado pode ser enviado até ele responder.'),
  131049: e('meta', 'Meta segurou a mensagem de marketing', 'A Meta decidiu não entregar para não encher o contato de mensagens de marketing de empresas. É um limite da Meta por pessoa; não é bloqueio nem falha do sistema. Tente outro dia ou espere ele responder.'),
  131050: e('contato', 'contato parou de receber marketing', 'O contato pediu ao WhatsApp para não receber mais mensagens de marketing desta empresa. Só volta se ele escrever primeiro.'),
  // conteúdo e mídia
  131051: e('meta', 'tipo de mensagem não aceito', 'A Meta não aceita este tipo de mensagem por este canal.'),
  131052: e('contato', 'mídia do contato não baixou', 'A Meta não conseguiu baixar o arquivo que o contato mandou. Peça pra ele enviar de novo.'),
  131053: e('meta', 'arquivo recusado pela Meta', 'A Meta não aceitou o arquivo: formato ou tamanho fora do permitido pelo WhatsApp, ou o link do arquivo não abriu. Tente outro formato ou um arquivo menor.'),
  // configuração do número
  33: e('conta', 'número do WhatsApp não encontrado', 'A Meta não reconheceu o número de envio da empresa. Quem administra a conta precisa conferir a conexão do número.'),
  131037: e('conta', 'nome do número sem aprovação', 'O nome de exibição do número ainda não foi aprovado pela Meta. Os envios voltam quando a Meta aprovar.'),
  131045: e('conta', 'número sem registro na Meta', 'O número de envio da empresa não está registrado direito na Meta. Quem administra a conta precisa refazer o registro.'),
  131057: e('meta', 'conta em manutenção na Meta', 'A conta do WhatsApp está em manutenção na Meta. Os envios voltam quando a Meta terminar.'),
  133000: e('conta', 'registro do número incompleto', 'O número foi desconectado pela metade na Meta. Quem administra a conta precisa concluir o registro.'),
  133005: e('conta', 'PIN do número errado', 'O PIN de verificação em duas etapas do número não confere. Quem administra a conta precisa conferir o PIN.'),
  133006: e('conta', 'número precisa ser verificado de novo', 'A Meta pede que o número da empresa seja verificado de novo antes de voltar a enviar.'),
  133008: e('conta', 'tentativas de PIN esgotadas', 'Muitas tentativas erradas do PIN do número. A Meta libera nova tentativa depois de um tempo.'),
  133009: e('conta', 'PIN digitado rápido demais', 'O PIN do número foi tentado rápido demais. Espere e tente de novo.'),
  133010: e('conta', 'número não registrado na Meta', 'O número de envio da empresa não está registrado na Meta.'),
  133015: e('conta', 'espere pra registrar o número', 'O número foi apagado recentemente na Meta. É preciso esperar alguns minutos antes de registrar de novo.'),
  // modelo de mensagem
  132000: e('modelo', 'variáveis do modelo não batem', 'A quantidade de campos preenchidos não bate com a do modelo aprovado na Meta. É preciso conferir as variáveis do modelo.'),
  132001: e('modelo', 'modelo não existe na Meta', 'A Meta não achou este modelo com esse nome e idioma. Ele pode ter sido apagado ou ainda não foi aprovado.'),
  132005: e('modelo', 'modelo ficou longo demais', 'Com as variáveis preenchidas, o texto passou do tamanho máximo que a Meta aceita. Encurte o que vai nas variáveis.'),
  132007: e('modelo', 'conteúdo do modelo recusado', 'O texto preenchido no modelo fere a política de formato da Meta (por exemplo, quebra de linha ou caractere não permitido numa variável).'),
  132012: e('modelo', 'formato da variável errado', 'Uma variável do modelo foi preenchida num formato diferente do que a Meta espera (texto, data, moeda ou mídia).'),
  132015: e('modelo', 'modelo pausado pela Meta', 'A Meta pausou este modelo porque muita gente bloqueou ou denunciou. Use outro modelo; a Meta reavalia com o tempo.'),
  132016: e('modelo', 'modelo desativado pela Meta', 'A Meta desativou este modelo de vez, depois de pausas seguidas por baixa qualidade. É preciso criar outro.'),
  132068: e('modelo', 'formulário bloqueado pela Meta', 'O formulário (Flow) ligado a esta mensagem está bloqueado na Meta.'),
  132069: e('modelo', 'formulário limitado pela Meta', 'O formulário (Flow) ligado a esta mensagem está com envios limitados na Meta.'),
  // instabilidade
  1: e('instavel', 'erro desconhecido na Meta', 'A Meta devolveu um erro sem explicação. Costuma passar sozinho; mande de novo em alguns minutos.'),
  2: e('instavel', 'serviço da Meta fora do ar', 'O serviço da Meta ficou fora do ar por um momento. Mande de novo em alguns minutos.'),
  131000: e('instavel', 'erro interno da Meta', 'A Meta teve uma falha interna ao processar o envio. Costuma passar sozinho; mande de novo em alguns minutos.'),
  131016: e('instavel', 'Meta sobrecarregada', 'O serviço do WhatsApp na Meta está sobrecarregado. Mande de novo em alguns minutos.'),
  133004: e('instavel', 'serviço da Meta indisponível', 'O serviço da Meta está indisponível por um momento. Mande de novo em alguns minutos.'),
  // parâmetros
  100: e('modelo', 'dado inválido no envio', 'A Meta recusou um dos dados do envio (número, texto ou variável) por formato inválido.'),
  131008: e('modelo', 'falta um dado obrigatório', 'Faltou um dado que a Meta exige neste envio (por exemplo, uma variável do modelo vazia).'),
  131009: e('modelo', 'dado inválido no envio', 'A Meta recusou um dos dados do envio por formato inválido.'),
  131005: e('conta', 'acesso negado pela Meta', 'A Meta negou o acesso desta conta ao envio. Quem administra a conta precisa conferir as permissões.'),
  135000: e('instavel', 'erro genérico da Meta', 'A Meta recusou o envio sem detalhar o motivo. Mande de novo; se repetir, fale com o suporte.'),
}

// outro código da faixa de modelo (132xxx) que não está acima
const MODELO_RECUSADO = e('modelo', 'modelo recusado pela Meta', 'A Meta recusou este modelo de mensagem. É preciso conferir o modelo no Gerenciador do WhatsApp.')

// erros sem código: do Chatwoot (que fica entre o CRM e a Meta) e de rede
const POR_TEXTO: [RegExp, Item][] = [
  [/template not found|invalid template name/i, CODIGOS[132001]],
  [/re-?engagement|24.?hour/i, CODIGOS[131047]],
  [/timed? ?out|timeout/i, e('instavel', 'Meta demorou a responder', 'A Meta não respondeu a tempo. A mensagem pode não ter saído; mande de novo em alguns minutos.')],
  [/\b5\d\d\b.*(error|erro)|internal server error|bad gateway|service unavailable/i, e('instavel', 'Meta fora do ar no momento do envio', 'O servidor da Meta respondeu com erro na hora do envio. Mande de novo em alguns minutos.')],
]

// número não oficial (Uazapi pelo Chatwoot): a Meta não entra no envio, então timeout e erro de servidor são da
// conexão do aparelho. Pedido do Léo em 26/11/2026: a CND (Uazapi) via "Meta demorou a responder" num áudio.
const POR_TEXTO_NAO_OFICIAL: [RegExp, Item][] = [
  [/timed? ?out|timeout/i, e('nao_oficial', 'a conexão do número demorou a responder', 'A mensagem pode ter saído mesmo assim: confira no celular do número antes de mandar de novo.')],
  [/\b5\d\d\b.*(error|erro)|internal server error|bad gateway|service unavailable/i, e('nao_oficial', 'a conexão do número falhou no envio', 'A conexão do número não oficial deu erro na hora do envio. Mande de novo em alguns minutos; se repetir, confira se o celular do número está conectado.')],
]

/**
 * envio que pode ter saído: no número não oficial o Chatwoot espera a Uazapi só 5 s e marca falha no timeout,
 * mas a Uazapi costuma mandar mesmo assim (áudio e arquivo passam dos 5 s). A tela mostra "não confirmado",
 * em âmbar, e não "não foi entregue".
 */
export function envioIncerto(texto: string | null | undefined, { oficial = true }: { oficial?: boolean } = {}): boolean {
  return !oficial && /timed? ?out|timeout/i.test(String(texto ?? ''))
}

/** o código da Meta num texto: "131026: ...", "(#132000) ...", "code 132001" */
export function codigoMeta(texto: string | null | undefined): number | null {
  // só no começo ("131026: ..."), entre (#...) ou depois de "code": número solto no meio do texto não é código
  const m = String(texto ?? '').match(/^\s*\(?#?(\d{1,6})\)?\s*:|\(#(\d{1,6})\)|\bcode[:\s]+(\d{1,6})\b/i)
  const d = m?.[1] ?? m?.[2] ?? m?.[3]
  return d ? Number(d) : null
}

/**
 * o erro da Meta em português; texto que não é da Meta nem conhecido volta como veio.
 * `oficial: false` (número não oficial): não fala em Meta; só traduz timeout e erro de servidor.
 */
export function explicarErroMeta(texto: string | null | undefined, { oficial = true }: { oficial?: boolean } = {}): ErroMeta | null {
  const original = String(texto ?? '').trim()
  if (!original) return null
  if (!oficial) {
    const item = POR_TEXTO_NAO_OFICIAL.find(([re]) => re.test(original))?.[1]
    return item ? { ...item, codigo: null, original } : { codigo: null, original, origem: 'nao_oficial', titulo: original, explicacao: '' }
  }
  const codigo = codigoMeta(original)
  const porCodigo = codigo == null ? null
    : CODIGOS[codigo] ?? (codigo >= 132000 && codigo < 133000 ? MODELO_RECUSADO : null)
  if (porCodigo) return { ...porCodigo, codigo, original }
  const porTexto = POR_TEXTO.find(([re]) => re.test(original))?.[1]
  if (porTexto) return { ...porTexto, codigo, original }
  // código da faixa da Meta (13xxxx) que não está na lista: diz que é da Meta, com o texto dela
  if (codigo != null && codigo >= 130000 && codigo < 140000) {
    return { codigo, original, origem: 'meta', titulo: 'recusado pela Meta', explicacao: `A Meta recusou o envio (código ${codigo}). O motivo que ela deu: "${original.replace(/^\(?#?\d+\)?:?\s*/, '')}".` }
  }
  return { codigo, original, origem: 'instavel', titulo: original, explicacao: '' }
}

/** numa frase só, pra aviso de uma linha: "Pagamento pendente na Meta. Conta da empresa na Meta: A conta..." */
export function fraseErroMeta(texto: string | null | undefined, opcoes?: { oficial?: boolean }): string {
  const x = explicarErroMeta(texto, opcoes)
  if (!x) return ''
  if (!x.explicacao) return x.original
  const t = x.titulo.charAt(0).toUpperCase() + x.titulo.slice(1)
  return `${t}. ${ROTULO_ORIGEM[x.origem]}: ${x.explicacao}${x.codigo != null ? ` (código ${x.codigo})` : ''}`
}
