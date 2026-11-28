// Tipos da Amanda em código. As portas são o que fala com fora (Chatwoot, Supabase, modelo, avisos); o teste
// troca todas por falsas e roda o caminho inteiro sem rede.
import type { Modelo } from '../_motor/modelo.ts'
import type { LinhaMemoria } from '../_motor/laco.ts'
import type { Json } from './rodar.ts'

export type ModoAmanda = 'desligado' | 'sombra' | 'ativo'
export type Arquivo = { bytes: Uint8Array; mime: string; nome: string }

/** o corpo do webhook message_created do Chatwoot (só o que a Amanda lê) */
// deno-lint-ignore no-explicit-any
export type CorpoWebhook = Record<string, any>

export type Config = {
  /** caixas que a Amanda atende (hoje a 5, Uazapi; no dia da Meta, a caixa nova) */
  caixas: number[]
  /** caixas da API oficial da Meta: assinatura no texto, janela de 24 h, eco do celular */
  caixasMeta: number[]
  /** content_attributes.autor das bolhas da IA (o dash e o CRM separam IA de equipe por ele) */
  autor: string
  /** id do usuário do Chatwoot que a IA usa (o code_equipe_celular ignora o que ele manda) */
  usuarioIa: number
  /** a primeira linha das bolhas de texto na caixa da Meta (na Uazapi quem assina é a integração) */
  assinatura: string
  /** contexto.pausa_no_celular do motor do MIP: a equipe respondeu pelo celular, a IA se cala (etiqueta humano) */
  pausaNoCelular: boolean
  /** espera da junção ("Wait" do n8n, 25 s), entre bolhas ("2 segundos", 4 s) e entre as fotos do bandô (4 s) */
  esperas: { juncao: number; entreBolhas: number; antiCorrida: number }
  /** link da conversa no aviso */
  chatwootPainel: string
}

export type Execucao = {
  id: string; modo: ModoAmanda; telefone: string; conversa: number
  entrada?: string; resposta?: string; bolhas?: string[]; enviadas?: number; interrompida?: boolean
  handoff?: Json | null; ferramentas?: unknown[]; erro?: string; tokens_entrada?: number; tokens_saida?: number; status?: string
}

export type Portas = {
  agora(): Date
  esperar(ms: number): Promise<void>
  novoId(): string
  chatwoot: {
    /** payload de /conversations/:id/messages; null quando a leitura falhou */
    mensagens(conta: number, conversa: number): Promise<Json[] | null>
    /** a conversa (meta, labels, can_reply); null quando falhou */
    conversa(conta: number, conversa: number): Promise<Json | null>
    enviarTexto(conta: number, conversa: number, texto: string, atributos: Json): Promise<void>
    enviarArquivo(conta: number, conversa: number, a: Arquivo): Promise<void>
    /** POST /labels: troca a lista inteira (como o n8n faz); false quando falhou */
    etiquetar(conta: number, conversa: number, etiquetas: string[]): Promise<boolean>
    lerEtiquetas(url: string): Promise<Json | null>
    gravarEtiquetas(url: string, etiquetas: string[]): Promise<boolean>
    atualizarContato(url: string, corpo: Json): Promise<boolean>
    nota(conta: number, conversa: number, texto: string): Promise<void>
    baixar(url: string): Promise<Arquivo | null>
  }
  banco: {
    modo(): Promise<ModoAmanda>
    /** config_automacoes.ia_responde ('1' quando não há linha); '0' = modo observação */
    iaResponde(): Promise<string>
    lead(whatsapp: string): Promise<Json | null>
    criarLead(campos: Json): Promise<void>
    reativarHistorico(whatsapp: string): Promise<void>
    /** o "Postgres | CRM segue vivo" (upsert do observador) */
    crmSegueVivo(v: { identificador: string; whatsapp: string; nome: string; labels: string; linha: string; conta: string; conversa: string }): Promise<void>
    /** PATCH crm_sombrear_ia?<filtro> */
    atualizarLead(filtro: string, campos: Json): Promise<void>
    tabela(nome: string): Promise<Json[]>
    inserir(tabela: string, linha: Json): Promise<Json | null>
    memoria: { ler(sessao: string): Promise<{ message: LinhaMemoria | string }[]>; gravar(sessao: string, linhas: LinhaMemoria[]): Promise<void> }
    entrada: {
      /** null = mensagem repetida (o webhook pode chegar duas vezes) */
      empilhar(m: { mensagemId: string; conversa: number; telefone: string; conteudo: string }): Promise<number | null>
      ultimaPendente(telefone: string): Promise<number | null>
      temPendente(telefone: string): Promise<boolean>
      /** consome as pendentes até `ateId` (a rajada) e devolve o conteúdo em ordem */
      consumir(telefone: string, ateId: number, execucao: string): Promise<string[]>
    }
    trava: { pegar(telefone: string, dono: string, segundos: number): Promise<boolean>; soltar(telefone: string, dono: string): Promise<void> }
    /** amanda_estado: o $getWorkflowStaticData do n8n e as chaves que o Redis guardava (interrompida, resgate) */
    estado: { ler(chave: string): Promise<{ valor: unknown; em: string } | null>; gravar(chave: string, valor: unknown): Promise<void>; apagar(chave: string): Promise<void> }
    execucao: { abrir(e: Execucao): Promise<void>; fechar(id: string, x: Partial<Execucao>): Promise<void> }
    aviso(a: { tipo: string; texto: string; enviado: boolean; canal: string; conversa?: number | null }): Promise<void>
  }
  /** o modelo da Secretaria (Muse, mesmo do nó "2.5Flash1") */
  modelo: Modelo
  /** chat/completions cru do Muse: leitura de mídia, sub-agentes e o analista do CRM */
  completar(corpo: Json): Promise<Json | null>
  /** o "transcreverAudio" (OpenAI, whisper); '' quando falhou */
  transcrever(a: Arquivo): Promise<string>
  /** canal dos avisos internos: grupo da equipe e alerta de falha (avisos.ts). Nunca a Uazapi da loja */
  avisos: { grupo(texto: string, origem: string): Promise<boolean>; alerta(texto: string): Promise<boolean> }
  /** nome do item do catálogo (o "http_uazapi | catalogo_info"); null quando não deu */
  catalogo(id: string): Promise<string | null>
  /** áudio e fotos fixos do bucket stella-midia */
  midiaFixa(nome: string): Promise<Arquivo | null>
}
