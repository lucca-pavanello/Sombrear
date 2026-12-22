export const ADMIN_EMAIL = 'luccapavanallo@gmail.com';
export const ESTOQUE_EMAIL = 'luccapavanallo@gmail.com';

// ESPELHA as rotas do switch Qual_Responsavel no n8n (Supervisor XTzhHWUmv0ewvhh4).
// Responsável fora desta lista não tem rota de WhatsApp — não adicionar nomes
// sem criar a rota correspondente no n8n. ('Teste' existe no n8n mas é só p/ QA.)
export const RESPONSAVEIS = ['Sombrear', 'Stella', 'Rogério', 'Thais', 'Gregório', 'Sueli', 'Persianas de Fábrica'];

/** Modo TV (botão no topo + tecla P). Desligado a pedido da loja; `true` religa os dois. */
export const MODO_TV_ATIVO: boolean = false;

export const META_KEY = 'sombrear-meta-mensal';

export const MODELOS = ['Rolo', 'Romeu e Julieta', 'Vertical', 'Horizontal', 'Painel', 'Cortina'];

export const SUGESTOES_AMBIENTE = ['Sala', 'Quarto', 'Quarto 1', 'Quarto 2', 'Escritório', 'Cozinha', 'Varanda', 'Banheiro', 'Hall', 'Suíte'];

export type ModeloFieldRule = {
  obrigatorio: string[]
  opcional: string[]
  naplicavel: string[]
  avisos?: string[]
}

export const MODELO_RULES: Record<string, ModeloFieldRule> = {
  'Rolo': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento', 'Cor Ferragem'],
    naplicavel:  [],
  },
  'Rolo Motorizado': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade', 'Cor/Motor'],
    opcional:    ['Acabamento'],
    naplicavel:  [],
    avisos:      ['Motor obrigatório — informe o modelo no campo Cor/Motor'],
  },
  'Romeu e Julieta': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento', 'Cor/Motor'],
    naplicavel:  [],
  },
  'Romana': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento'],
    naplicavel:  ['Cor Ferragem'],
  },
  'Vertical': {
    obrigatorio: ['Artigo/Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    [],
    naplicavel:  ['Acabamento', 'Cor Ferragem'],
    avisos:      ['Altura mínima técnica: 1,50m', 'Área cobrada mínima: 1,50m²'],
  },
  'Horizontal': {
    obrigatorio: ['Artigo/Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento (bandô)'],
    naplicavel:  ['Cor Ferragem'],
    avisos:      ['Área cobrada mínima: 1,50m²'],
  },
  'Painel': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento'],
    naplicavel:  ['Cor Ferragem'],
  },
  'Cortina': {
    obrigatorio: ['Tecido', 'Medidas (L × A)', 'Quantidade'],
    opcional:    ['Acabamento', 'Cor Ferragem'],
    naplicavel:  [],
  },
}

export const DEFAULT_RESPONSAVEL = 'Sombrear';

// Paginação
export const PAGE_SIZE = 50;
export const LEADS_PAGE_SIZE = 12;
export const ORCS_PAGE_SIZE = 12;

// Agente IA — horário comercial e alertas
export const HORA_INICIO = 8;
export const HORA_FIM = 18;
export const ESPERA_HORAS = 2;

// Chatwoot (host descoberto nos workflows do n8n) — link "Ver conversa" nos leads
export const CHATWOOT_BASE_URL = 'https://n8n-chatwoot.yjlhot.easypanel.host';

// Estoque — labels em português dos ENUMs
export const TIPOS_PRODUTO: Record<string, string> = {
  tecido:    'Tecido',
  ferragem:  'Ferragem',
  acessorio: 'Acessório',
}

export const UNIDADES: Record<string, string> = {
  metro:         'Metro',
  metro_quadrado: 'Metro quadrado',
  peca:          'Peça',
  kit:           'Kit',
  par:           'Par',
}

export const CLASSES_ABC: Record<string, string> = {
  A:         'A',
  B:         'B',
  C:         'C',
  sem_dados: 'Sem dados',
}

export const NIVEIS_ACESSO: Record<string, string> = {
  balcao:    'Balcão',
  acessivel: 'Acessível',
  medio:     'Médio',
  fundo:     'Fundo',
  deposito:  'Depósito',
}
