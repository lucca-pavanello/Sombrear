// @ts-nocheck
// GERADO por scripts/amanda/gerar-vivo.mjs a partir de amanda/n8n-vivo/. NÃO EDITAR: muda no n8n, tira foto e gera de novo.
// Cada função tem o corpo do nó Code vivo, sem mudança. O n8n roda o corpo com `this.helpers` e os globais
// `$`, `$input`, `$getWorkflowStaticData`; aqui eles chegam por parâmetro (vivo/rodar.ts monta).
// O que a foto tirou (token, telefone, grupo) aparece como <removido>, <telefone>, <grupo>: o helpers.httpRequest
// da Amanda reconhece esses envios pela URL e manda pelo canal de avisos (avisos.ts), nunca pela Uazapi da loja.

export const CODIGO = {
  "agente::code_handoff | pedido_ou_pessoa": async function ($, $input, $getWorkflowStaticData, Date, console) {
// ---- formato do aviso pro grupo (Lucca, 17/09): nome, situacao, resumo de uma frase, link ----
// resumo_conversa carrega log bruto colado no FIM: so vale o trecho antes do primeiro "\n["
const avisoPrimeiraFrase = (s) => {
  let t = String(s == null ? '' : s);
  const corte = t.search(/\n\s*\[/);
  if (corte >= 0) t = t.slice(0, corte);
  t = t.replace(/\s+/g, ' ').trim();
  return t.startsWith('[') ? '' : t;
};
const avisoCurta = (s, max = 140) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  const j = c.lastIndexOf(' ');
  return (j > 60 ? c.slice(0, j) : c).replace(/[\s,.;:—-]+$/, '') + '…';
};
// mensagem literal so serve de resumo se disser alguma coisa ("Carlos" sozinho nao diz)
const avisoLiteralUtil = (s) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.split(' ').filter(w => /[A-Za-zÀ-ÿ0-9]{2}/.test(w)).length >= 3 ? t : '';
};
// ---- montarAviso v2 (Lucca, 17/09): *Nome - numero* / *Motivo:* resumo / link ----
const avisoLimpo = (s) => String(s == null ? '' : s).replace(/[*_~]/g, '').replace(/\s+/g, ' ').trim();
const avisoTelefone = (s) => {
  const d = String(s == null ? '' : s).replace(/\D/g, '');
  if (/^55\d{10,11}$/.test(d)) {
    const n = d.slice(4);
    return '(' + d.slice(2, 4) + ') ' + n.slice(0, n.length - 4) + '-' + n.slice(-4);
  }
  return d ? '+' + d : '';
};
const montarAviso = ({ nome, telefone, situacao, resumo, link }) => {
  const cab = [avisoLimpo(nome), avisoTelefone(telefone)].filter(Boolean).join(' - ') || 'Cliente sem nome';
  const r = avisoCurta(avisoLimpo(resumo));
  return '*' + cab + '*\n\n' + [r ? '*' + situacao + ':* ' + r : '*' + situacao + '*', link].filter(Boolean).join('\n');
};

// Handoff deterministico v5 (20/08). Amanda (IA) x Stella (atendente REAL).
// v5 (feedback da loja): quando o cliente cita a Stella, a Amanda NAO pergunta o que ele prefere — ela se apresenta
// e AFIRMA que vai informar a Stella. Se o nome do cliente ja e conhecido, avisa o time na hora; se nao, pede o nome
// e so avisa quando ele responder. O estado mora nas etiquetas da conversa (ja vem no payload do webhook).
// ---- v16 (17/12, Lucca): trava de cortina LIGADA de novo — a Stella quer testar o calculo antes de a Amanda
// cotar cortina sozinha. Cortina vai pra equipe (coleta ambiente + medida + nome). Quando liberar, vire para false.
const CORTINA_PARA_EQUIPE = true;

const si4 = $('setarInfo4').first().json.msg || {};
const body = $('Webhook3').first().json.body || {};
const bruto = String($('setarInfo').first().json.msgLead || '');
let t = ' ' + bruto + ' ';
// tirar prefixos de SISTEMA (citacao/interrupcao carregam texto da propria IA)
t = t.replace(/\[[^\]]*«[^»]*»[^\]]*\]/g, ' ');
t = t.replace(/\[o cliente respondeu[^\]]*\]/gi, ' ');
t = t.replace(/\[[A-ZÇÃÕÉÍÓÚÂÊÔ_ ]{4,}[^\]]*\]/g, ' ');
t = t.toLowerCase();

const labels = (((body.conversation || {}).labels) || []).map(String);
const AG_PEDIDO = 'aguardando-pedido';
const AG_NOME = 'aguardando-nome';
const AG_CORTINA = 'aguardando-cortina';
const temLabel = (x) => labels.some(l => l.toLowerCase() === x);

// ---- nome do cliente: CRM primeiro, depois o contato do Chatwoot (ignorando nome que e so numero) ----
let nomeCrm = '';
try { nomeCrm = String(($('PuxarNumeroLead').first().json || {}).nome || '').trim(); } catch (e) { }
const nomeContato = String(si4.nomeLead || '').trim();
const contatoValido = /[A-Za-zÀ-ÿ]{3}/.test(nomeContato) && !/^\+?\d[\d\s()-]*$/.test(nomeContato);
const nomeCliente = nomeCrm || (contatoValido ? nomeContato : '');

// ---- MODO ESTREIA (expira sozinho em 2026-09-04): cliente que JA conversava com a loja
// antes da IA vai DIRETO pro humano — a IA fica MUDA, etiqueta e avisa o grupo.
// Fonte: snapshot dos 993 chats individuais do aparelho da loja em 21/08 (pre-go-live),
// sem os numeros de teste. Depois de 04/09 este bloco vira no-op e a IA atende todos.
const LEGADO_ATE = '2026-09-04';
const LEGADO = new Set(JSON.parse('["<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>","<telefone>"]'));
const numLead = String(si4.numberLead || '').replace(/\D/g, '');
const hojeSP = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
if (hojeSP <= LEGADO_ATE && LEGADO.has(numLead) && !temLabel('humano')) {
  const horaL = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  const linkL = 'https://n8n-chatwoot.yjlhot.easypanel.host/app/accounts/' + si4.id_conta + '/conversations/' + si4.id_conversa;
  const msgL = bruto.replace(/\s+/g, ' ').trim().slice(0, 220);
  return [{ json: { handoff: false, legado: true, etapa: 'legado',
    motivo: 'cliente de antes da IA (modo estreia)', resposta: '', avisar_grupo: true,
    alerta: ['🤝 *AGUARDANDO A EQUIPE — CLIENTE JÁ EM ATENDIMENTO*', '',
      '*Cliente:* ' + (nomeCliente || 'sem nome') + ' — ' + numLead,
      '*Desde:* ' + horaL,
      '*Mensagem:* «' + msgL + '»', '', linkL].join('\n'),
    labels_novas: Array.from(new Set([...labels, 'humano'])),
    nome_cliente: nomeCliente } }];
}

// ---- gatilhos ----
const fazerPedido = /(fazer|faz|realizar|montar|passar|solicitar)\s+(um\s+|o\s+|meu\s+|uma\s+|a\s+)?(pedido|encomenda)/.test(t);
const posseForte = /(meu|minha|meus|minhas)\s+(pedido|encomenda|compra)|fiz\s+(um|o|uma|a)\s+(pedido|encomenda|compra)|\b(comprei|encomendei|paguei)\b/.test(t);
const posseFraca = /(meu|minha|meus|minhas)\s+(persianas?|cortinas?|instala[cç][aã]o|entrega|produto)/.test(t);
const temStatus = /como\s+(est[aá]|ta|anda|fica)|\bstatus\b|andamento|previs[aã]o|\bprazo\b|quando\s+(chega|fica|vem|entrega|instala|sai)|cad[eê]|chegou|ficou\s+pront|j[aá]\s+(est[aá]|ta|saiu|ficou)|demor(a|ou)|atras|rastrei|(saber|not[ií]cia|novidade|informa[cç][aã]o|posi[cç][aã]o)|\bentrega\b/.test(t);
// v6 (21/08, caso Luciano): "temos noticia DAS persianas?" — sem possessivo — e pos-venda igual.
// Artigo definido + palavra FORTE de status dispara; prazo/entrega genericos ficam de fora (pre-venda).
const statusForte = /\bstatus\b|andamento|not[ií]cia|novidade|posi[cç][aã]o|cad[eê]|chegou|ficou\s+pront|atras(o|ad)|demor(a|ou)|rastrei|j[aá]\s+(saiu|ficou)/.test(t);
const artigoProduto = /\b(d[ao]s?)\s+(persianas?|cortinas?|pedidos?|encomendas?|entregas?|instala[cç][aã]o|produtos?|compras?)\b/.test(t);
const pedido = (posseForte && !fazerPedido) || (posseFraca && temStatus) || (artigoProduto && statusForte);

// citar a Stella JA e motivo de handoff (ela e a atendente real) — menos quando e so cortesia ("obrigada, Stella!")
const citaStella = /\bstella\b/.test(t);
const soCortesia = /^[\s\W]*(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|obg|valeu|vlw|ok|blz|beleza|tudo bem|at[eé] mais|tchau)[\s\W]*(stella)?[\s\W]*$/.test(t.trim());
const chamaPessoa = /(falar|conversar)\s+com\s+(um[a]?\s+)?(atendente|pessoa|humano|algu[eé]m)|atendente\s+humano|quero\s+atendente|n[aã]o\s+quero\s+falar\s+com\s+rob[oô]/.test(t);
const querGente = (citaStella && !soCortesia) || chamaPessoa;

// CORTINA (temporario): qualquer pedido de cortina vai pra equipe. Nao dispara quando ele NEGA a cortina
// ("nao quero cortina", "cortina nao") nem quando so cita a cortina que ja tem pra trocar por persiana.
const citaCortina = /\bcortinas?\b/.test(t);
const negaCortina = /(n[aã]o|nada de|sem)\s+(quero\s+|e\s+|é\s+|de\s+)?cortinas?|cortinas?\s+n[aã]o/.test(t);
const trocarCortina = /(trocar|substituir|tirar)\s+(a\s+|as\s+|minha\s+|minhas\s+)?cortinas?/.test(t);
// v10 (30/10, caso Marcia): "quero fazer a cotacao no rolo. Deixando a cortina por enquanto" virou handoff
// de cortina e repetiu a pergunta da medida. ADIAR a cortina conta como negar; e pedir uma PERSIANA na mesma
// mensagem deixa a Amanda responder (ela cota a persiana e nao cota a cortina).
const adiaCortina = /(deixa(ndo|r|mos)?|esquece(ndo|r)?|fora)\s+(a\s+|as\s+)?cortinas?|cortinas?\s+(fica(m)?\s+)?(pra|para|mais\s+pra)\s+depois|cortinas?\s+(depois|por\s+enquanto\s+n[aã]o)/.test(t);
const citaPersiana = /\bpersianas?\b|\brol[oô]s?(?![a-zà-ÿ])|\bdouble\b|\bromanas?\b|\bph\b|\bpv\b/.test(t);
// v14 (06/11, revisao de 05/11, conversa 554): "cortina romana" e pedido de CORTINA (Lucca: "quando pedi cortina
// deve passar pra equipe"), mesmo a Romana estando na calculadora. Se no mesmo pedido vier tambem uma persiana
// a parte (lamina, madeira, rolo...), e pedido MISTO: a cortina vai pra equipe por aviso no grupo e a Amanda
// segue cotando so a persiana, sem etiqueta humano.
const CORTINA_MODELO = /\bcortinas?\s+(?:de\s+|tipo\s+|estilo\s+)?(romanas?|rol[oô]s?(?![a-zà-ÿ])|double)/;
const cortinaNomeada = CORTINA_PARA_EQUIPE && CORTINA_MODELO.test(t) && !negaCortina && !adiaCortina && !trocarCortina;
const semCortinaNomeada = t.replace(new RegExp(CORTINA_MODELO.source, 'g'), ' ');
const persianaAParte = cortinaNomeada && /\bpersianas?\b|l[aâ]minas?|horizonta(l|is)|vertica(l|is)|\bdouble\b|\brol[oô]s?(?![a-zà-ÿ])|\bph\b|\bpv\b/.test(semCortinaNomeada);
// v12 (05/11, pedido da loja + conversa 544): muita gente chama persiana de "cortina". So vai direto pra equipe a
// cortina CLARA (tecido, forro, trilho, varao..., lavagem/conserto, ou o CRM ja diz cortina). Ja no orcamento de
// persiana (modelo no CRM), "as cortinas" e a propria persiana e a Amanda segue. No resto, pergunta antes:
// "cortina de tecido ou persiana?". A pergunta fica na memoria do workflow (nao em etiqueta: fora do repasse
// ninguem tira etiqueta) e a resposta decide.
let modeloCrm = '';
try { modeloCrm = String(($('PuxarNumeroLead').first().json || {}).modelo_interesse || '').toLowerCase(); } catch (e) { }
const PERSIANA = /persianas?|rol[oô]s?(?![a-zà-ÿ])|double|romanas?|horizonta(l|is)|vertica(l|is)|l[aâ]minas?|sobe e desce|enrola|pain[eé]is|painel|tela solar|\bph\b|\bpv\b/;
const TECIDO = /tecido|linho|voil|voal|forro|trilho|var[aã]o|wave|prega|franzid|xale|cortineiro|pano/;
const SERVICO = /\b(lav(ar|agem|ando)|limp(eza|ar)|higieniza[cç][aã]o|higienizar|consert(o|ar)|reform(a|ar))\b/;
const persianaNoCrm = PERSIANA.test(modeloCrm) && !/cortina/.test(modeloCrm);
const cortinaClara = TECIDO.test(t) || SERVICO.test(t) || /cortina/.test(modeloCrm);
const pedeCortina = /(quero|queria|gostaria|orçamento|orcamento|or[cç]ar|cotar|cota[cç][aã]o|fazer|tamb[eé]m|al[eé]m)\s+(d[eao]s?\s+|uma?s?\s+|as?\s+|de\s+uma?\s+)?cortinas?|cortinas?\s+(sob\s+medida|tamb[eé]m|blackout)|\be\s+(uma?\s+|as?\s+)?cortinas?/.test(t);
const memoria = $getWorkflowStaticData('global');
const chaveConfirma = 'confirma_' + String(si4.id_conversa || '');
const confirmando = memoria[chaveConfirma] && Number(memoria[chaveConfirma].em || 0) > Date.now() - 24 * 3600 * 1000 ? memoria[chaveConfirma] : null;
// resposta a "tecido ou persiana?": persiana (sem tecido) = Amanda segue; o resto = cortina, como antes
const respondeuPersiana = !!confirmando && PERSIANA.test(t) && !TECIDO.test(t) && !/cortina/.test(t.replace(/cortina\s+ou\s+persiana/, ''));
// "nao sei a diferenca", "tanto faz": a Amanda explica e segue (e o que a loja quer: nao passar a toa)
const naoSabe = !!confirmando && !respondeuPersiana && !TECIDO.test(t) && /n[aã]o\s+sei|diferen[cç]a|tanto\s+faz|qualquer\s+(uma|um)|n[aã]o\s+entendi/.test(t);
if (confirmando) delete memoria[chaveConfirma];
const chaveMisto = 'misto_' + String(si4.id_conversa || '');
const cortinaComEquipe = Number(memoria[chaveMisto] || 0) > Date.now() - 24 * 3600 * 1000;
// tecido: a mensagem do pedido (ambiente, medida) vale junto com a resposta
if (confirmando && !respondeuPersiana && !naoSabe) t = ' ' + String(confirmando.msg || '').toLowerCase() + ' ' + t;
const cortinaGenerica = CORTINA_PARA_EQUIPE && citaCortina && !negaCortina && !adiaCortina && !trocarCortina && !citaPersiana && !cortinaClara;
const cortinaEhPersiana = cortinaGenerica && persianaNoCrm && !pedeCortina;
const confirmarCortina = cortinaGenerica && !cortinaEhPersiana && !confirmando && !cortinaComEquipe;
const querCortina = !respondeuPersiana && !naoSabe && !confirmarCortina && !cortinaComEquipe && (!!confirmando ||
  (cortinaNomeada && !persianaAParte) ||
  ((CORTINA_PARA_EQUIPE || SERVICO.test(t)) && citaCortina && !negaCortina && !adiaCortina && !trocarCortina && !citaPersiana && !cortinaEhPersiana));
// o que a Amanda precisa saber quando a resposta foi "persiana" (a pergunta e o pedido nao passaram por ela)
let contexto_ia = respondeuPersiana || naoSabe ? '\n---\nCONTEXTO (sistema): o cliente tinha escrito "' + String(confirmando.msg || '').slice(0, 300)
  + '"; o sistema perguntou se era cortina de tecido ou persiana (Rolô, Romana, Double) e ele respondeu agora. '
  + (respondeuPersiana ? 'É persiana: siga o atendimento de persiana a partir daí.'
    : 'Ele ainda não sabe qual das duas (é normal, muita gente chama tudo de cortina): sem corrigir nem dar aula, conte em uma linha o jeito de cada uma (a cortina é de tecido e corre no trilho ou varão; a persiana, como a Rolô e a Romana, sobe e desce) e pergunte qual combina mais com o que ele imagina pro ambiente.') : '';

// cortina: pergunta SO o que falta — ambiente e medida que o cliente ja deu estao no CRM
let crmCortina = {};
try { crmCortina = $('PuxarNumeroLead').first().json || {}; } catch (e) { }
const crmTem = (k) => String(crmCortina[k] == null ? '' : crmCortina[k]).trim() !== '';
// v11 (05/11, revisao de 04/11): SERVICO na cortina que ele ja tem (lavagem, limpeza, conserto) nao e confeccao:
// nao pede medida do vao, pede quantas sao e onde (conversa 547: lavagem das cortinas de um colegio).
let servicoCortina = (t.match(/\b(lav(ar|agem|ando)|limp(eza|ar)|higieniza[cç][aã]o|higienizar|consert(o|ar)|reform(a|ar))\b/) || [''])[0];
let nomeServico = /^lav/.test(servicoCortina) ? 'lavagem' : /^(limp|higien)/.test(servicoCortina) ? 'limpeza' : servicoCortina ? 'conserto' : '';
let oServico = nomeServico === 'conserto' ? 'o conserto' : 'a ' + nomeServico;
// v11: medida que ele ja mandou na mensagem conta (conversa 544: mandou "1.55 de altura" e ouviu o pedido da
// medida inteira). Com so a altura, pede so a largura; com so a largura, so a altura.
const NUM = '(\\d+(?:[.,]\\d+)?)';
const medidaDe = (nome) => (t.match(new RegExp(NUM + '\\s*(?:m|cm|metros?)?\\s*(?:de\\s+)?' + nome)) || t.match(new RegExp(nome + '\\s*(?:de|:|é)?\\s*' + NUM)) || [])[1] || '';
const alturaDita = medidaDe('altura'), larguraDita = medidaDe('largura');
const parDito = new RegExp(NUM + '\\s*(?:m|cm)?\\s*(?:x|por|\\*)\\s*' + NUM).test(t);
const MEDIDA_INTEIRA = 'a medida do vão (largura x altura)';
const medidaFalta = crmTem('medidas_coletadas') || parDito || (alturaDita && larguraDita) ? ''
  : alturaDita ? 'a largura' : larguraDita ? 'a altura' : MEDIDA_INTEIRA;
const anotei = medidaFalta && medidaFalta !== MEDIDA_INTEIRA
  ? 'Anotei ' + (alturaDita || larguraDita).replace('.', ',') + ' de ' + (alturaDita ? 'altura' : 'largura') + '. ' : '';
const faltaCortina = servicoCortina ? [
  'quantas cortinas são, em quais ambientes e pra quando precisa',
  nomeCliente ? '' : 'o seu nome',
].filter(Boolean) : [
  crmTem('ambiente') ? '' : 'o ambiente',
  medidaFalta,
  nomeCliente ? '' : 'o seu nome',
].filter(Boolean);
const listaPt = (a) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
// nada faltando: ja passa pra equipe agora, sem perguntar de novo
const cortinaDireta = querCortina && faltaCortina.length === 0;
// v11 (conversa 544): a mensagem que chega logo depois do repasse (antes da etiqueta humano valer) repetia
// a mesma frase fixa. Repasse de cortina feito nesta conversa ha menos de 2 h: so confirma o complemento.
const chaveRepasse = 'cortina_' + String(si4.id_conversa || '');
const repassouAgora = Number(memoria[chaveRepasse] || 0) > Date.now() - 2 * 3600 * 1000;
// o servico (lavagem...) vem na 1a mensagem; a resposta a coleta ja nao cita: guarda ate o repasse
const chaveServico = 'servico_' + String(si4.id_conversa || '');
if (!servicoCortina && temLabel(AG_CORTINA) && memoria[chaveServico]) { servicoCortina = memoria[chaveServico].servico; nomeServico = memoria[chaveServico].nome; oServico = nomeServico === 'conserto' ? 'o conserto' : 'a ' + nomeServico; }
const pedidoServico = servicoCortina && memoria[chaveServico] ? memoria[chaveServico].msg : '';

// ---- etapa ----
// respostas pendentes primeiro: qualquer mensagem fecha o ciclo e avisa o time
let etapa = '';
if (temLabel(AG_PEDIDO)) etapa = 'dados_recebidos';
else if (temLabel(AG_NOME)) etapa = 'nome_recebido';
else if (temLabel(AG_CORTINA)) etapa = 'cortina_recebida';
else if (pedido) etapa = 'pedir_dados';
else if (confirmarCortina) etapa = 'confirmar_cortina';
else if (querCortina) etapa = cortinaDireta ? 'cortina_recebida' : 'pedir_cortina';
else if (querGente) etapa = nomeCliente ? 'passar_stella' : 'pedir_nome';

// v13 (05/11, ideia da revisao de 04/11, conversa 544): antes de passar a cortina, confere se cada ambiente
// citado veio com as duas medidas ("Sala 01 3,46 1,63 Sala 02 2,40" = falta uma da Sala 02). Pergunta UMA vez
// so o que falta; a resposta seguinte passa de qualquer jeito, com as medidas resumidas pro grupo.
const AMB = /(sala(?:\s+de\s+(?:estar|jantar|tv|reuni[aã]o))?|quarto|su[ií]te|cozinha|copa|escrit[oó]rio|reuni[aã]o|varanda|sacada|banheiro|closet|recep[cç][aã]o|lavanderia|hall|corredor|janela|porta)(\s+(?:\d{1,2}(?![.,]\d)|[a-d]\b))?/g;
const medidasPorAmbiente = (texto) => {
  const achados = [...String(texto).matchAll(AMB)];
  const geral = (String(texto).match(/tod[ao]s?[^0-9]{0,30}(\d+(?:[.,]\d+)?)\s*(?:m|cm|metros?)?\s*(?:de\s+)?(altura|largura)/)
    || String(texto).match(/(?:altura|largura)\s+(?:de\s+)?tod[ao]s?\s*(?:é|e|:)?\s*(\d+(?:[.,]\d+)?)/) || []);
  return achados.map((m, i) => {
    const ate = i + 1 < achados.length ? achados[i + 1].index : String(texto).length;
    const pedaco = String(texto).slice(m.index + m[0].length, ate).replace(/tod[ao]s?[\s\S]*$/, '');
    const nums = (pedaco.match(/\d+[.,]\d+|\b\d{2,3}\b/g) || []).slice(0, 2);
    if (nums.length === 1 && geral[1]) nums.push(geral[1]);
    const nome = m[0].replace(/\s+/g, ' ').trim();
    return { nome: nome.charAt(0).toUpperCase() + nome.slice(1), nums: nums.map((n) => n.replace('.', ',')) };
  }).filter((a) => a.nums.length);
};
const chaveConferiu = 'conferiu_' + String(si4.id_conversa || '');
const jaConferiu = memoria[chaveConferiu] && Number(memoria[chaveConferiu].em || 0) > Date.now() - 24 * 3600 * 1000 ? memoria[chaveConferiu] : null;
const textoMedidas = (jaConferiu ? String(jaConferiu.msg || '').toLowerCase() + ' ' : '') + t;
const ambientes = etapa === 'cortina_recebida' && !servicoCortina ? medidasPorAmbiente(textoMedidas) : [];
const faltando = ambientes.filter((a) => a.nums.length === 1);
if (etapa === 'cortina_recebida' && !repassouAgora && !jaConferiu && faltando.length) etapa = 'conferir_medidas';
if (jaConferiu && etapa !== 'conferir_medidas') delete memoria[chaveConferiu];
const resumoMedidas = ambientes.map((a) => a.nome + ': ' + a.nums.join(' x ')).join(' · ');

const handoff = etapa !== '';
const preambulo = 'Aqui é a Amanda, do primeiro atendimento da Sombrear. ';
// Encerramentos AFIRMATIVOS (feedback da cliente, 21/08): repasse fecha com ponto/exclamacao,
// nunca com ", tá?" — pergunta só quando a Amanda realmente precisa de resposta (coleta).
const primeiroNome = (nomeCliente || '').split(' ')[0];
const resposta =
  etapa === 'pedir_dados' ? 'Olá, tudo bem com vc? Por gentileza, deixe o seu nome e o número do pedido (se tiver com vc), que o setor responsável entrará em contato.'
  : etapa === 'dados_recebidos' ? (primeiroNome ? 'Perfeito, ' + primeiroNome + '! ' : 'Perfeito! ') + 'Já passei pro pessoal aqui verificar e já lhe damos um retorno!'
  : etapa === 'pedir_nome' ? (citaStella ? preambulo : '') + 'Vou informar a Stella para dar continuidade ao seu atendimento — só me confirma o seu nome, por favor?'
  : etapa === 'nome_recebido' ? 'Obrigada! Já avisei a Stella, ela dá continuidade no seu atendimento.'
  : etapa === 'conferir_medidas' ? (() => {
      const completos = ambientes.filter((a) => a.nums.length === 2);
      const f = faltando[0];
      const de = (nome) => /^(quarto|escrit|banheiro|closet|hall|corredor)/i.test(nome) ? 'Do' : 'Da';
      return (completos.length ? 'Anotei ' + completos.map((a) => a.nome + ' ' + a.nums.join(' x ')).join(' e ') + '. ' : 'Anotei! ')
        + (faltando.length === 1 ? (de(f.nome) + ' ' + f.nome + ' veio só ' + f.nums[0] + ': qual é a outra medida?')
          : 'Ficou faltando uma medida ' + faltando.map((a) => de(a.nome).toLowerCase() + ' ' + a.nome + ' (veio ' + a.nums[0] + ')').join(' e ') + '. Quais são as outras?');
    })()
  : etapa === 'confirmar_cortina' ? (primeiroNome ? 'Legal, ' + primeiroNome + '! ' : 'Legal! ') + 'Você tá pensando numa cortina de tecido ou numa persiana, tipo Rolô ou Romana?'
  : etapa === 'pedir_cortina' ? (servicoCortina
      ? 'Entendi, é ' + oServico + ' das cortinas que vocês já têm! Pra equipe já te passar certinho, me fala ' + listaPt(faltaCortina) + '?'
      : faltaCortina.length === 1 && anotei
      ? 'Cortina a gente faz sob medida! ' + anotei + 'E ' + medidaFalta + ', qual é?'
      : 'Cortina a gente faz sob medida! ' + anotei + 'Pra equipe já montar certinho pra você, me passa ' + listaPt(faltaCortina) + '?')
  : etapa === 'cortina_recebida' && repassouAgora ? 'Anotado! Já deixei isso também com a equipe de cortinas, tá?'
  : etapa === 'cortina_recebida' ? (cortinaDireta
      ? 'Cortina a gente faz sob medida! Já passei as suas medidas pra equipe de cortinas, eles seguem com você daqui.'
      : 'Perfeito, obrigada! Já passei pra equipe de cortinas, eles seguem com você daqui.')
  : (citaStella ? preambulo : '') + 'Vou informar a Stella para dar continuidade ao seu atendimento.';

// v14: pedido MISTO (cortina nomeada + persiana): a cortina vai pra equipe por aviso no grupo, sem etiqueta humano,
// e a Amanda segue so com a persiana. A mensagem da automacao vem pronta (Lucca: "deixar a mensagem da automacao bem bom").
const querAuto = /automa|motoriz|alexa|wi-?fi|zigbee/.test(t);
const misto = etapa === '' && cortinaNomeada && persianaAParte && !cortinaComEquipe && !respondeuPersiana && !naoSabe;
if (misto) {
  const nomeModelo = ((t.match(CORTINA_MODELO) || [])[1] || '').replace(/s$/, '');
  const modeloBonito = /^rol/.test(nomeModelo) ? 'rolô' : nomeModelo;
  const amb = ((t.match(AMB) || [])[0] || '').replace(/\s+/g, ' ').trim();
  const pares = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:m|cm)?\s*(?:x|por)\s*(\d+(?:[.,]\d+)?)/g)].map((m) => m[1] + ' x ' + m[2]);
  const numM = String(si4.numberLead || '').replace(/\D/g, '');
  const linkM = 'https://chat.pavanello.ia.br/app/accounts/' + si4.id_conta + '/conversations/' + si4.id_conversa;
  const cab = [avisoLimpo(nomeCliente), avisoTelefone(numM)].filter(Boolean).join(' - ') || 'Cliente sem nome';
  const textoGrupo = '🪟 *' + cab + '*\n\n*Quer orçamento de cortina ' + modeloBonito + (querAuto ? ', com e sem automação' : '') + ':* '
    + (amb ? amb + '. ' : '') + (pares.length ? 'Medidas na conversa (cortina e persiana): ' + pares.join(' · ') + '. ' : '')
    + (/wi-?fi|zigbee/.test(t) ? 'Perguntou o protocolo (Wi-Fi ou Zigbee). ' : '')
    + 'A Amanda segue só com a persiana; a cortina é com vocês.\n' + linkM;
  const TESTE = ['<telefone>'];
  if (TESTE.indexOf(numM) === -1 && !/QA_HARNESS/.test(bruto)) {
    try {
      await this.helpers.httpRequest({ method: 'POST', url: 'https://lucca.uazapi.com/send/text',
        headers: { token: '<removido>', 'Content-Type': 'application/json' },
        body: { number: '<grupo>@g.us', text: textoGrupo, linkPreview: false, track_source: 'n8n-cortina-mista' },
        json: true, timeout: 15000 });
    } catch (e) { }
  }
  memoria[chaveMisto] = Date.now();
  contexto_ia += '\n---\nCONTEXTO (sistema): o cliente pediu CORTINA ' + modeloBonito + ' e também persiana. A cortina NÃO é com você: o sistema já passou o pedido da cortina pra equipe de cortinas, com as medidas'
    + (querAuto ? ' e o pedido com e sem automação' : '') + '. Nesta resposta, conte isso numa frase afirmativa, mais ou menos assim: "A cortina ' + modeloBonito + ' quem orça é a nossa equipe de cortinas'
    + (querAuto ? ', já com a versão motorizada e a manual pra você comparar' : '') + '. Já passei as suas medidas pra eles e eles te respondem por aqui."'
    + (/wi-?fi|zigbee/.test(t) ? ' Sobre o protocolo (Wi-Fi ou Zigbee): a equipe confirma junto, no orçamento.' : '')
    + ' Depois siga SÓ com a persiana, no fluxo normal (medida do vão, calculadora). Nunca cote a cortina, nunca dê preço dela e nunca prometa "já te retorno" sobre ela.';
} else if (cortinaComEquipe && etapa === '') {
  contexto_ia += '\n---\nCONTEXTO (sistema): a cortina deste cliente já está com a equipe de cortinas (o sistema já passou o pedido com as medidas). Não cote a cortina nem a motorização dela e não prometa retorno seu: se ele perguntar, diga que a equipe de cortinas responde por aqui. Persiana segue com você normalmente.';
}

// etiquetas: enquanto espera o cliente a IA segue ativa; ao fechar o ciclo, pausa (humano)
const limpas = labels.filter(l => [AG_PEDIDO, AG_NOME, AG_CORTINA].indexOf(l.toLowerCase()) === -1);
const labels_novas =
  etapa === 'pedir_dados' ? Array.from(new Set([...labels, AG_PEDIDO]))
  : etapa === 'pedir_nome' ? Array.from(new Set([...labels, AG_NOME]))
  : etapa === 'pedir_cortina' ? Array.from(new Set([...labels, AG_CORTINA]))
  : etapa === 'confirmar_cortina' ? labels
  : etapa === 'conferir_medidas' ? labels
  : Array.from(new Set([...limpas, 'humano']));

// so avisa quando ha o que contar (nunca nas etapas em que ainda estamos perguntando)
const avisar_grupo = ['dados_recebidos', 'nome_recebido', 'passar_stella', 'cortina_recebida'].indexOf(etapa) !== -1;

const num = String(si4.numberLead || '').replace('+', '');
const link = 'https://chat.pavanello.ia.br/app/accounts/' + si4.id_conta + '/conversations/' + si4.id_conversa;
const msgLimpa = bruto.replace(/\s+/g, ' ').trim().slice(0, 220);
const ehPedido = etapa === 'dados_recebidos';
const ehCortina = etapa === 'cortina_recebida' || etapa === 'pedir_cortina' || etapa === 'confirmar_cortina' || etapa === 'conferir_medidas';
if (etapa === 'confirmar_cortina') memoria[chaveConfirma] = { em: Date.now(), msg: msgLimpa };
if (etapa === 'conferir_medidas') memoria[chaveConferiu] = { em: Date.now(), msg: msgLimpa };
if (etapa === 'pedir_cortina' && servicoCortina) memoria[chaveServico] = { servico: servicoCortina, nome: nomeServico, msg: msgLimpa };
if (etapa === 'cortina_recebida') { memoria[chaveRepasse] = Date.now(); delete memoria[chaveServico]; }
const motivo = ehPedido ? 'cliente respondeu os dados do pedido'
  : ehCortina ? 'CORTINA — a IA nao cota cortina por enquanto, a equipe assume'
  : etapa === 'pedir_dados' ? 'perguntou do PEDIDO em andamento'
  : etapa === 'nome_recebido' ? 'cliente confirmou o nome — quer falar com a Stella'
  : etapa === 'passar_stella' ? (citaStella ? 'cliente citou a Stella' : 'pediu atendente humano') : '';

// Formato do aviso v9 (Lucca, 17/09): nome / situacao / resumo de uma frase / link.
// O resumo vem do CRM quando existe — a ultima mensagem literal costuma ser so o nome.
let crmAviso = {};
try { crmAviso = $('PuxarNumeroLead').first().json || {}; } catch (e) { }
const cv = (k) => String(crmAviso[k] == null ? '' : crmAviso[k]).trim();
const msgSemSistema = bruto.replace(/\[[^\]]*«[^»]*»[^\]]*\]/g, ' ')
  .replace(/\[o cliente respondeu[^\]]*\]/gi, ' ').replace(/\[[A-ZÇÃÕÉÍÓÚÂÊÔ_ ]{4,}[^\]]*\]/g, ' ')
  .replace(/\s+/g, ' ').trim();
const pedidoCortina = [cv('modelo_interesse'), cv('ambiente'), cv('medidas_coletadas')].filter(Boolean).join(' — ');
const alerta = montarAviso(
  ehCortina ? { emoji: '🪟', nome: nomeCliente, telefone: num,
      situacao: repassouAgora ? 'Complemento do pedido de cortina' : servicoCortina ? 'Quer ' + nomeServico + ' de cortina' : 'Quer orçamento de cortina',
      resumo: (resumoMedidas ? resumoMedidas + (pedidoCortina ? ' (' + pedidoCortina + ')' : '') : '') || (servicoCortina || repassouAgora ? [pedidoServico, msgSemSistema].filter(Boolean).join(' / ') : '') || pedidoCortina || cv('status_motivo') || avisoLiteralUtil(msgSemSistema), link }
  : ehPedido ? { emoji: '📦', nome: nomeCliente, telefone: num, situacao: 'Aguarda retorno do pedido',
      resumo: msgSemSistema, link }
  : { emoji: '💬', nome: nomeCliente, telefone: num, situacao: 'Quer falar com a Stella',
      resumo: cv('status_motivo') || avisoLiteralUtil(msgSemSistema), link });

return [{ json: { handoff, etapa, motivo, resposta, avisar_grupo, alerta, labels_novas, nome_cliente: nomeCliente, contexto_ia } }];

  },
  "agente::Code": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Divide a resposta em balões (1 por linha) e preserva o bloco de ORÇAMENTO
// (template oficial) INTACTO numa única mensagem, com bullets e negrito do WhatsApp.
const src = $input.first().json;
const raw = src.message_agent || src.output || "";
if (typeof raw !== "string" || !raw.trim()) {
  return [{ json: { output: "Opa, me embolei aqui rapidinho \ud83d\ude05 Pode repetir sua última mensagem?" } }];
}
let texto = raw.replace(/\\n/g, "\n");
const out = [];
function pushLinhas(t) {
  let x = t
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/`{1,3}/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\*/g, "");
  for (const l of x.split(/\n/)) { const s = l.trim(); if (s) out.push(s); }
}
// Cabecalho do template: linha "*ORÇAMENTO - Nome*", "*ORÇAMENTO*" ou "ORÇAMENTO" (sem nome, quando o cliente
// ainda nao disse) — antes so reconhecia "ORÇAMENTO - " e o bloco sem nome virava 1 balao por linha (bug 18/08).
const mHead = texto.match(/^[ \t]*\*?ORÇAMENTO(?:\s*-[^\n]*)?\*?[ \t]*$/m);
const idx = mHead ? mHead.index : -1;
let idxAjustado = idx;
if (idx === -1) {
  pushLinhas(texto);
} else {
  pushLinhas(texto.slice(0, idxAjustado));
  let bloco = texto.slice(idxAjustado);
  const fim = "984 \ud83d\udccd";
  const e = bloco.indexOf(fim);
  let resto = "";
  if (e !== -1) { resto = bloco.slice(e + fim.length); bloco = bloco.slice(0, e + fim.length); }
  out.push(bloco.trim());
  pushLinhas(resto);
}
if (out.length === 0) out.push("Opa, me embolei aqui rapidinho \ud83d\ude05 Pode repetir sua última mensagem?");
return out.map(msg => ({ json: { output: msg } }));
  },
  "agente::code_catalogo | detectar_id": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Clique de item do catalogo do WhatsApp chega como texto cru tipo
// "\ud83e\uddfe\n\ud83c\udff7\ufe0f Sombrear Decor\n\ud83d\udd22 1\n\ud83c\udd94 932523862616574"
// (achado real, 27/08 - conversa da Mirella). So o ID do produto vem no texto;
// nome/foto do produto precisam de lookup a parte (ver node http_uazapi | catalogo_info).
const conversa = $('setarInfo4').first().json.msg.conversa || '';
const m = conversa.match(/\ud83c\udd94\s*(\d+)/);
return [{ json: { catalogId: m ? m[1] : '', msgOriginal: conversa } }];

  },
  "agente::code_catalogo | montar_msg": async function ($, $input, $getWorkflowStaticData, Date, console) {
const original = $('code_catalogo | detectar_id').first().json.msgOriginal;
let nome = null;
try { nome = $input.first().json.response && $input.first().json.response.name; } catch (e) {}
const msgFinal = nome
  ? `[cliente clicou no item do catalogo: ${nome}] ${original}`
  : `[cliente clicou em um item do catalogo, mas nao deu pra identificar qual] ${original}`;
return [{ json: { msgFinal } }];

  },
  "agente::code_estado | interrompida": async function ($, $input, $getWorkflowStaticData, Date, console) {

// Monta o estado da resposta interrompida
const todas = $('Code').all().map(i => String(i.json.output || ''));
let enviadas = [];
try {
  const e = $('redis_enviadas | ler').first().json.enviadas;
  enviadas = Array.isArray(e) ? e.map(String) : [];
} catch (err) { /* lista vazia */ }
const restantes = todas.slice(enviadas.length);
return [{ json: { estado: JSON.stringify({
  e: enviadas.join(' | ').slice(0, 900),
  r: restantes.join(' | ').slice(0, 900),
}) } }];

  },
  "agente::code_midia_modelo | extrair": async function ($, $input, $getWorkflowStaticData, Date, console) {
// o marcador chega como "[MIDIA_MODELO:modelo:tecido:acabamento]" -- tira o invólucro e
// separa os 3 campos. Segmento vazio vira null (coringa), nunca string vazia.
const bruto = ($('Loop Over Items').item.json.output || '').trim()
const miolo = bruto.slice('[MIDIA_MODELO:'.length, -1)
const partes = miolo.split(':').map(s => s.trim())
const semVazio = (v) => (v ? v : null)
return [{ json: {
  modelo: semVazio(partes[0]),
  tecido: semVazio(partes[1]),
  acabamento: semVazio(partes[2]),
} }]
  },
  "agente::code_midia_modelo | escolher": async function ($, $input, $getWorkflowStaticData, Date, console) {
// mesma precedencia de precoMl.ts/acharRegraPreco: a linha mais especifica ganha. Uma
// linha com tecido_tipo/acabamento nulo eh coringa (vale pra qualquer valor daquele eixo).
// Sem candidato -> url vazia, e quem chamou trata como "sem foto pra isso", sem quebrar nada.
let alvo = {}
try { alvo = $('code_midia_modelo | extrair').first().json } catch (e) { /* sem alvo, sem foto */ }

let linhas = []
try { linhas = $input.all().map(i => i.json).filter(l => l && l.url) } catch (e) { /* Supabase falhou -- trata como 0 linhas */ }

const candidatos = linhas.filter(l =>
  (l.tecido_tipo == null || l.tecido_tipo === alvo.tecido) &&
  (l.acabamento == null || l.acabamento === alvo.acabamento)
)
if (!candidatos.length) return [{ json: { url: '' } }]

const peso = (l) => (l.tecido_tipo != null ? 1 : 0) + (l.acabamento != null ? 1 : 0)
const melhor = [...candidatos].sort((a, b) => peso(b) - peso(a))[0]
return [{ json: { url: melhor.url } }]
  },
  "agente::code_equipe_celular | etiqueta": async function ($, $input, $getWorkflowStaticData, Date, console) {
// 05/11 (revisão de 04/11, conversa 550): a loja falou com o cliente pelo celular ("Olá Stella", "Bom dia") numa
// conversa sem a etiqueta humano e a Amanda respondeu por cima; a loja apagou a mensagem dela (8 vezes em 14 dias,
// 3 apagadas). Mensagem da equipe pelo celular = a equipe assumiu: põe a etiqueta humano, como quando ela assume
// pelo painel. Pelo celular = outgoing com source_id do WhatsApp; a Amanda (usuário 5) e o que sai pela API
// (repasse, disparo) nascem sem source_id e não contam.
const b = $('Webhook3').first().json.body || {};
if (b.message_type !== 'outgoing' || b.private === true || !b.source_id) return [];
if (Number((b.sender || {}).id) === 5 || (b.content_attributes || {}).autor) return [];
const conv = b.conversation || {};
const labels = (conv.labels || []).map(String).filter(Boolean);
if (labels.some((l) => l.toLowerCase() === 'humano')) return [];
const espera = ['aguardando-pedido', 'aguardando-nome', 'aguardando-cortina'];
return [{ json: {
  conta: String((b.account || {}).id || ''), conversa: String(conv.id || ''),
  labels_novas: Array.from(new Set([...labels.filter((l) => espera.indexOf(l.toLowerCase()) === -1), 'humano'])),
} }];

  },
  "agente::code_observador | com a equipe": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Observador da conversa (21/08 v2). Registra no CRM o que a IA NÃO vai responder:
//   · conversa que a equipe assumiu (etiqueta `humano`)
//   · qualquer conversa enquanto a IA está em MODO OBSERVAÇÃO (config ia_responde='0')
//   · e as respostas das próprias atendentes, pro CRM ter os dois lados
// Nenhum modelo é chamado aqui: só carimba. Saída vazia = ramo morre (mensagem que não interessa).
const b = $('Webhook3').first().json.body || {};

const tipo = String(b.message_type || '');
if (tipo !== 'incoming' && tipo !== 'outgoing') return [];   // 'activity' é evento do painel
if (b.private === true) return [];                            // nota interna não é conversa

// o CLIENTE é sempre o contato da conversa — para 'outgoing', `sender` é a atendente
const contato = ((b.conversation || {}).meta || {}).sender || {};
const msg0 = (((b.conversation || {}).messages) || [])[0] || {};
const tel = String(
  contato.phone_number || (msg0.sender || {}).phone_number || (tipo === 'incoming' ? (b.sender || {}).phone_number : '') || ''
).replace(/\D/g, '');
if (!tel) return [];

const texto = String(b.content || '').replace(/\s+/g, ' ').trim();
const anexos = ((msg0.attachments || []).length) || 0;
const conteudo = texto || (anexos ? '[enviou ' + anexos + ' arquivo(s)]' : '[mensagem sem texto]');

const labels = (((b.conversation || {}).labels) || []).map(String).filter(Boolean);
const comEquipe = labels.some((l) => l.toLowerCase() === 'humano');
const contexto = comEquipe ? 'com a equipe' : 'IA observando';
const quem = tipo === 'outgoing'
  ? (String((b.sender || {}).name || '').trim() || 'atendimento')
  : 'cliente';

const quando = new Date().toLocaleString('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
});

const nome = String(contato.name || '').replace(/^~/, '').trim();

return [{
  json: {
    identificador: tel + '@s.whatsapp.net',
    whatsapp: tel,
    nome: /[A-Za-zÀ-ÿ]{2}/.test(nome) ? nome : '',   // "~+55 17 9..." não é nome
    labels: labels.join(', '),
    linha: '[' + quando + ' · ' + contexto + '] ' + quem + ': ' + conteudo.slice(0, 300),
    conta: String(((b.account || {}).id) || ''),
    conversa: String(((b.conversation || {}).id) || ''),
  },
}];

  },
  "agente::code_tipo_arquivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Decide o que fazer com um anexo do tipo "file" (Chatwoot).
// Com a Uazapi, figurinha chega como image/webp (vai pela rota da imagem),
// entao "file" aqui e documento de verdade: PDF, Word, Excel, etc.
// O Gemini le PDF nativamente; os outros formatos a gente pede em PDF ou foto.
const b = $('Webhook3').first().json.body || {};
const m = b; // evento raiz = a mensagem do cliente (messages[0] pode ser a da Stella)
const att = (m.attachments || [])[0] || {};

const ext = String(att.extension || '')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');
const url = String(att.data_url || '');
const nome = (url.split('?')[0].split('/').pop() || '').slice(0, 80);

// legenda que o cliente escreveu junto do arquivo (costuma explicar o envio)
const legenda = String(m.content || '').trim();

return [{ json: {
  ext: ext,
  nome: nome,
  legenda: legenda,
  ehPdf: ext === 'pdf',
} }];

  },
  "agente::code_achar_falhadas": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Resgate: so outgoing, status failed, ultimos 5 min, ainda nao resgatadas.
const ja = new Set((($('redis_resgatadas_ler').first().json.resgatadas) || []).map(String));
const payload = ($input.first().json.payload) || [];
const agora = Math.floor(Date.now() / 1000);
const conv = $('Webhook3').first().json.body.conversation.id;
const acc = $('Webhook3').first().json.body.account.id;
const saida = [];
for (const m of payload) {
  if (m.message_type !== 1) continue;
  if (String(m.status) !== 'failed') continue;
  const txt = String(m.content || '').trim();
  if (!txt || txt.indexOf('could not be sent') >= 0) continue;
  if ((agora - Number(m.created_at || 0)) > 300) continue;
  if (ja.has(String(m.id))) continue;
  saida.push({ json: { acc: acc, conv: conv, msg_id: String(m.id), content: txt } });
}
if (!saida.length) console.log('resgate: nada a reenviar');
return saida;
  },
  "agente::proximos_dias": async function ($, $input, $getWorkflowStaticData, Date, console) {
const days = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');

let result = `Hoje é ${days[now.getDay()]} ${pad(now.getDate())}/${pad(now.getMonth()+1)}/${String(now.getFullYear()).slice(2)} às ${pad(now.getHours())}:${pad(now.getMinutes())}\n`;

for (let i = 1; i <= 6; i++) {
  const future = new Date(now);
  future.setDate(now.getDate() + i);

  let label = '';

  if (i === 1) {
    label = `Amanhã é ${days[future.getDay()]} ${pad(future.getDate())}/${pad(future.getMonth()+1)}/${String(future.getFullYear()).slice(2)}`;
  } else if (i === 2) {
    label = `Depois de amanhã é ${days[future.getDay()]} ${pad(future.getDate())}/${pad(future.getMonth()+1)}/${String(future.getFullYear()).slice(2)}`;
  } else {
    label = `A próxima ${days[future.getDay()]} será dia ${pad(future.getDate())}/${pad(future.getMonth()+1)}/${String(future.getFullYear()).slice(2)}`;
  }

  result += `${label}\n`;
}

return [
  {
    json: {
      resultado: result.trim()
    }
  }
];

  },
  "sub-roteador-de-orcamentos::Adapter_Input": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Adapter_Input — mapeia inputs do Agente IA para o schema dos subworkflows do Supervisor
// + calcula preco_instalacao_total via tabela COLOCAÇÃO

function parseMoney(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  return parseFloat(String(v).replace(/\./g, '').replace(',', '.')) || 0;
}

const sheetRows = $input.all();
const tabelaColocacao = sheetRows.map(r => ({
  min:   Number(r.json.ml_min)  || 0,
  max:   Number(r.json.ml_max)  || 0,
  preco: Number(r.json.preco)   || 0,
})).filter(r => r.max > 0);

const inp = $('When Executed by Agente IA | Sombrear').first().json;

// AUMENTOS DO VAO (regra da loja, 18/08): a Stella manda a medida do VAO; a persiana leva +10 cm de cada lado
// (+0,20 largura, +0,20 altura), todos os modelos de persiana. Sem aumento se o cliente disse que a medida ja e a
// final (Medida Final = sim). Cortina fica fora (regra propria). O dash NAO passa por aqui (vendedor digita final).
const AUMENTO = 0.20;
const larguraVao = parseFloat(inp.Largura) || 0;
const alturaVao  = parseFloat(inp.Altura)  || 0;
const medidaFinalInformada = /^(sim|s|true|1|final)/i.test(String(inp['Medida Final'] == null ? '' : inp['Medida Final']).trim());
const ehCortina = /cortina/i.test(String(inp.Modelo || ''));
// CORTINA (loja, 19/08): vao + 20 cm de cada lado -> largura +0,40; altura +0,40 (20 em cima + 20 embaixo) — mas se o vao
// for PORTA / a cortina ja sai do chao, so os 20 de cima (+0,20). Ex.: 2,00x1,00 -> 2,40x1,40; porta 2,00x2,10 -> 2,40x2,30.
const cortinaPorta = /^(sim|s|true|1|porta)/i.test(String(inp['Cortina Porta'] == null ? '' : inp['Cortina Porta']).trim());
const aplicarAumento = !medidaFinalInformada && larguraVao > 0 && alturaVao > 0;
const r2 = (v) => Math.round((v + 1e-9) * 100) / 100;
const addL = ehCortina ? 0.40 : AUMENTO;
const addA = ehCortina ? (cortinaPorta ? 0.20 : 0.40) : AUMENTO;
const largura    = aplicarAumento ? r2(larguraVao + addL) : larguraVao;
const altura     = aplicarAumento ? r2(alturaVao  + addA) : alturaVao;
const quantidade = parseInt(inp.Quantidade) || 1;
const mlTotal    = largura * quantidade;

const rowCol = tabelaColocacao.find(r => mlTotal >= r.min && mlTotal <= r.max);
const precoColocacao        = rowCol ? rowCol.preco : null;
const instalacaoSobConsulta = rowCol == null;

return [{
  json: {
    // Switch (Calcular_Orçamento) lê $json.Modelo
    Modelo: inp.Modelo,

    // Schema esperado pelos subworkflows do Supervisor (Edit Fields → Code_Calculadora)
    Zap:                      true,                        // força fluxo whats=true (Code_Calculadora computa vendas)
    Resp:                     'Agente IA',
    Responsavel:              'Agente IA',
    Cliente:                  inp.Client || 'Cliente',
    'Modelo de Persiana':     inp.Modelo,
    Tecido:                   inp.Tecido,
    Larg:                     largura,
    Alt:                      altura,
    Qtd:                      quantidade,
    'Cor Ferragem':           inp['Cor Ferragem'] || '',
    'Cor Ferragem /Motor':    inp['Cor Ferragem'] || '',
    Acabamentos:              inp.Acabamento || 'Sem',
    ambiente:                 inp.Ambiente,
    ambiente_label:           inp.Ambiente,
    ambiente_index:           0,
    total_ambientes:          1,
    ml_instalacao_total:      mlTotal,
    preco_instalacao_total:   precoColocacao,
    instalacao_sob_consulta:  instalacaoSobConsulta,
    cortina_tipo:             inp['Cortina Tipo'] || '',
    cortina_suporte:          inp['Cortina Suporte'] || '',
    cortina_forro:            inp['Cortina Forro'] || '',
    cortina_franzido:         inp['Cortina Franzido'] || '',
    cortina_colocacao:        inp['Cortina Colocacao'] || '',
    persiana_grupo:           null,
    // rastro dos aumentos (vai pro retorno da Stella e pro banco)
    medida_vao_largura:       larguraVao,
    medida_vao_altura:        alturaVao,
    medida_final_largura:     largura,
    medida_final_altura:      altura,
    aumento_aplicado:         aplicarAumento,
    medida_final_informada:   medidaFinalInformada,
    cortina_porta:            cortinaPorta,
  }
}];

  },
  "sub-roteador-de-orcamentos::code_eco_itens | originais": async function ($, $input, $getWorkflowStaticData, Date, console) {
return $input.all();
  },
  "sub-roteador-de-orcamentos::code_resolver | tecido_mais_barato": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_resolver | tecido_mais_barato — v2.2 BANCO + filtro por TIPO + alias de modelo (runOnceForAllItems)
// tipo vem de orig.economico_tipo ('blackout'|'tela_solar'|'decorativo') OU do texto do Tecido
// (ex.: 'MAIS BARATO BLACKOUT'). Sem tipo = qualquer (comportamento antigo).
const norm = (s) => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const brl = (v) => { let s = String(v == null ? '' : v).replace(/R\$|\s/g, ''); if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s); };

const mapa = all('supa_eco_modelos');
const tecidos = all('supa_eco_tecidos').map(t => ({ nome: t.nome, largura: Number(t.largura), preco: Number(t.preco), tipo: norm(t.tipo) }));
const artigos = all('supa_eco_artigos');
const ph50 = all('supa_eco_ph50');

const CAT = { 'PV': 'PV', 'PH_ALUMINIO': 'PH_ALUMINIO' };
// v2.2: a Stella manda 'PH Aluminio' / 'Rolo Motorizada' / 'PH 50'; o banco (precos_modelo_tecido) usa
// 'PH_Aluminio' / 'Rolo Motorizado' / 'PH_50'. Alias SÓ para a busca — o Modelo original segue pro Switch.
const ALIAS = { 'ROLO': 'Rolo', 'ROMANA': 'Romana', 'DOUBLE': 'Double', 'PV': 'PV',
  'ROLO MOTORIZADA': 'Rolo Motorizado', 'ROLO MOTORIZADO': 'Rolo Motorizado', 'ROLO_MOTORIZADO': 'Rolo Motorizado',
  'PH ALUMINIO': 'PH_Aluminio', 'PH_ALUMINIO': 'PH_Aluminio', 'PH ALUMÍNIO': 'PH_Aluminio',
  'PH 50': 'PH_50', 'PH_50': 'PH_50', 'PH50': 'PH_50' };
const ROTULO = { 'BLACKOUT': 'blackout', 'TELA_SOLAR': 'tela solar', 'TELA_SOLAR_1': 'tela solar 1%', 'TELA_SOLAR_3': 'tela solar 3%', 'DECORATIVO': 'decorativo' };

function tipoDoPedido(orig) {
  const campo = norm(orig.economico_tipo || '');
  if (campo === 'BLACKOUT' || campo === 'TELA_SOLAR' || campo === 'TELA_SOLAR_1' || campo === 'TELA_SOLAR_3' || campo === 'DECORATIVO') return campo;
  const txt = norm(orig.Tecido || '');
  if (/\bBK\b|BLACKOUT/.test(txt)) return 'BLACKOUT';
  // tela solar 1% x 3% sao produtos diferentes (loja, 18/08): o texto escolhe a faixa
  if (/(TELA|SCREEN|SOLAR).*\b1\s*%/.test(txt)) return 'TELA_SOLAR_1';
  if (/(TELA|SCREEN|SOLAR).*\b3\s*%/.test(txt)) return 'TELA_SOLAR_3';
  if (/TELA|SCREEN|SOLAR/.test(txt)) return 'TELA_SOLAR';
  if (/DECORATIV|TRANSL/.test(txt)) return 'DECORATIVO';
  return '';
}

const out = [];
for (const item of $('code_eco_itens | originais').all()) {
  const orig = { ...item.json };
  const modeloOrig = String(orig['Modelo de Persiana'] || '').trim();
  const modelo = ALIAS[norm(modeloOrig)] || modeloOrig;   // canônico p/ mapa/CAT/grupos
  const larg = parseFloat(orig.Larg) || 0;
  const alt = parseFloat(orig.Alt) || 0;
  const acab = norm(orig.Acabamentos || '');
  const tipoFiltro = tipoDoPedido(orig);
  const candidatos = [...new Set(mapa.filter(m => m.modelo === modelo).map(m => m.tecido_nome).filter(Boolean))];
  if (!candidatos.length) { console.log('econ: sem candidatos p/ ' + modelo); out.push({ json: orig }); continue; }

  const grupoTecidos = ['ROLO', 'ROMANA', 'DOUBLE', 'ROLO MOTORIZADO'].includes(norm(modelo));
  const grupoArtigo = ['PV', 'PH_ALUMINIO'].includes(norm(modelo));
  const opcoes = [];

  if (grupoTecidos) {
    for (const c of candidatos) {
      const lim = c.match(/AT[EÉ]\s*([\d.,]+)\s*X\s*([\d.,]+)/i);
      if (lim && (larg > brl(lim[1]) + 1e-9 || alt > brl(lim[2]) + 1e-9)) continue;
      const disp = tecidos.filter(r => norm(r.nome) === norm(c) && r.largura >= larg - 1e-9);
      if (!disp.length) continue;
      if (tipoFiltro && !(disp[0].tipo === tipoFiltro || (tipoFiltro === 'TELA_SOLAR' && (disp[0].tipo === 'TELA_SOLAR_1' || disp[0].tipo === 'TELA_SOLAR_3')))) continue;
      const melhor = disp.reduce((a, b) => (b.largura < a.largura ? b : a));
      opcoes.push({ nome: melhor.nome, rank: melhor.preco * melhor.largura, preco: melhor.preco });
    }
  } else if (grupoArtigo) {
    const cat = CAT[norm(modelo)];
    // PV: blackout so existe pelo prefixo "BK " no nome (precos_artigos nao tem coluna tipo).
    // Sem BK disponivel a lista fica vazia e o item falha alto — nunca cai no tecido comum.
    const filtraBK = norm(modelo) === 'PV' && (tipoFiltro === 'BLACKOUT' || tipoFiltro === 'DECORATIVO');
    // tipo que o modelo NAO tem (tela solar na PV; blackout/tela solar no PH Aluminio): nao troca por
    // outro tecido sem avisar — a lista fica vazia e o item segue com o texto original (falha alta)
    const tipoInexistente = !!tipoFiltro && tipoFiltro !== 'DECORATIVO' && !filtraBK;
    if (tipoInexistente) console.log('econ: ' + modelo + ' nao tem tecido do tipo ' + tipoFiltro);
    for (const c of (tipoInexistente ? [] : candidatos)) {
      if (filtraBK && /^BK /.test(norm(c)) !== (tipoFiltro === 'BLACKOUT')) continue;
      const row = artigos.find(r => r.categoria === cat && norm(r.nome) === norm(c));
      if (row) opcoes.push({ nome: c, rank: Number(row.preco), preco: Number(row.preco) });
    }
  } else if (norm(modelo) === 'PH_50') {
    const ph50Inexistente = !!tipoFiltro && tipoFiltro !== 'DECORATIVO';
    if (ph50Inexistente) console.log('econ: PH_50 nao tem tecido do tipo ' + tipoFiltro);
    const usarFita = acab.includes('FITA');
    for (const c of (ph50Inexistente ? [] : candidatos)) {
      const sep = c.indexOf(' - ');
      if (sep === -1) continue;
      const m = c.slice(0, sep), cor = c.slice(sep + 3);
      const row = ph50.find(r => norm(r.modelo) === norm(m) && norm(r.cor) === norm(cor));
      if (!row) continue;
      const preco = usarFita && row.preco_fita != null ? Number(row.preco_fita) : Number(row.preco_cadarco);
      if (isFinite(preco)) opcoes.push({ nome: c, rank: preco, preco });
    }
  } else {
    console.log('econ: modelo "' + modelo + '" sem regra de ranking');
    out.push({ json: orig }); continue;
  }

  if (!opcoes.length) {
    console.log('econ: nenhum tecido' + (tipoFiltro ? ' do tipo ' + tipoFiltro : '') + ' disponivel p/ ' + modelo + ' ' + larg + 'x' + alt);
    out.push({ json: orig }); continue;
  }
  opcoes.sort((a, b) => a.rank - b.rank || a.preco - b.preco);
  const escolhido = opcoes[0];
  console.log('econ: ' + modelo + ' ' + larg + 'x' + alt + (tipoFiltro ? ' [' + tipoFiltro + ']' : '') + ' -> ' + escolhido.nome);
  out.push({ json: { ...orig, Tecido: escolhido.nome, modo_economico: true,
    economico_tipo_usado: tipoFiltro ? (ROTULO[tipoFiltro] || tipoFiltro) : null,
    tecido_solicitado: orig.Tecido } });
}
return out;

  },
  "sub-roteador-de-orcamentos::Code in JavaScript": async function ($, $input, $getWorkflowStaticData, Date, console) {
const avisoCurta = (s, max = 140) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  const j = c.lastIndexOf(' ');
  return (j > 60 ? c.slice(0, j) : c).replace(/[\s,.;:—-]+$/, '') + '…';
};
// ---- montarAviso v2 (Lucca, 17/09): *Nome - numero* / *Motivo:* resumo / link ----
const avisoLimpo = (s) => String(s == null ? '' : s).replace(/[*_~]/g, '').replace(/\s+/g, ' ').trim();
const avisoTelefone = (s) => {
  const d = String(s == null ? '' : s).replace(/\D/g, '');
  if (/^55\d{10,11}$/.test(d)) {
    const n = d.slice(4);
    return '(' + d.slice(2, 4) + ') ' + n.slice(0, n.length - 4) + '-' + n.slice(-4);
  }
  return d ? '+' + d : '';
};
const montarAviso = ({ nome, telefone, situacao, resumo, link }) => {
  const cab = [avisoLimpo(nome), avisoTelefone(telefone)].filter(Boolean).join(' - ') || 'Cliente sem nome';
  const r = avisoCurta(avisoLimpo(resumo));
  return '*' + cab + '*\n\n' + [r ? '*' + situacao + ':* ' + r : '*' + situacao + '*', link].filter(Boolean).join('\n');
};

// Saída para o Agente IA — apenas valor + opcionais (bando, instalação)
function parseMoney(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  return parseFloat(String(v).replace(/\./g, '').replace(',', '.')) || 0;
}

const merged = $('Merge').first().json;
let eco = {};
try { eco = $('merge_economico | juntar_fluxos').first().json || {}; } catch (e) {}
let ad = {};
try { ad = $('Adapter_Input').first().json || {}; } catch (e) {}
// medida: vao informado x medida final cotada (com os aumentos da loja)
const m2 = (v) => (Math.round(Number(v || 0) * 100) / 100).toFixed(2).replace('.', ',');
const medida = {
  vao_largura: Number(ad.medida_vao_largura || 0), vao_altura: Number(ad.medida_vao_altura || 0),
  final_largura: Number(ad.medida_final_largura || 0), final_altura: Number(ad.medida_final_altura || 0),
  aumento_aplicado: ad.aumento_aplicado === true,
};
medida.texto = medida.aumento_aplicado
  ? m2(medida.final_largura) + ' x ' + m2(medida.final_altura) + ' (vão de ' + m2(medida.vao_largura) + ' x ' + m2(medida.vao_altura) + (/cortina/i.test(String(ad['Modelo de Persiana'] || '')) ? ' + aumentos de cortina)' : ' + 10 cm de cada lado)')
  : m2(medida.final_largura) + ' x ' + m2(medida.final_altura) + ' (medida final informada pelo cliente)';

const valor       = parseMoney(merged.valor_venda);
const valorBando  = parseMoney(merged.valor_venda_acabamento);
const valorInst   = parseMoney(merged.valor_instalacao);
const acabNome    = merged.acabamentos || '';
const sobConsulta = merged.instalacao_sob_consulta === true;

const opcionais = {};

if (valorBando > 0 && acabNome && acabNome !== 'Sem') {
  opcionais.bando = { nome: acabNome, valor: valorBando };
}

if (sobConsulta) {
  opcionais.instalacao = { sob_consulta: true };
} else if (valorInst > 0) {
  opcionais.instalacao = { valor: valorInst, sob_consulta: false };
}

// FALHA DE CALCULO: nunca devolver valor zero pro agente — declarar erro claro
if (!valor || valor <= 0) {
  // 18/09: o motivo vem dentro de raw_output, que o Code_Erro_Definitivo corta em 400 caracteres —
  // JSON.parse falhava e o cliente ouvia "vou confirmar com a equipe" por um tecido que so nao existe.
  // Agora pesca o campo "mensagem" por texto, mesmo cortado, no raw_output E na mensagem.
  const desescapa = (s) => String(s == null ? '' : s)
    .replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\s+/g, ' ').trim();
  const cortaPalavra = (s, max) => {
    const t = String(s == null ? '' : s).trim();
    if (t.length <= max) return t;
    const c = t.slice(0, max);
    const j = c.lastIndexOf(' ');
    return (j > 40 ? c.slice(0, j) : c).replace(/[\s,.;:—-]+$/, '') + '…';
  };
  const pescarMensagem = (txt) => {
    const m = String(txt == null ? '' : txt).match(/"mensagem"\s*:\s*"((?:[^"\\]|\\.)*)/);
    return m ? desescapa(m[1]) : '';
  };
  const motivoUtil = (m) => /^LARGURA:|n[aã]o encontrad|nenhuma largura|INDISPON[IÍ]VEL/i.test(String(m == null ? '' : m).trim());

  let motivo = String((merged && merged.motivo) || (eco && eco.motivo) || '').trim();
  if (!motivo) {
    for (const fonte of [merged && merged.raw_output, merged && merged.mensagem]) {
      const cand = pescarMensagem(fonte) || desescapa(fonte);
      if (motivoUtil(cand)) { motivo = cortaPalavra(cand, 400); break; }
    }
  }
  if (motivo) {
    return [{ json: { erro: true, motivo_especifico: motivo,
      mensagem: 'NAO foi possivel cotar por este motivo: ' + motivo +
        ' — explique isso ao cliente com suas palavras, de forma gentil, e ofereca a alternativa indicada. NAO diga que vai confirmar com a equipe.' } }];
  }
  // 18/08: erro SEM motivo -> a Stella promete 'vou confirmar com a equipe'. Avisar o grupo pra um humano fechar o valor.
  try {
    let inp = {}; try { inp = $('When Executed by Agente IA | Sombrear').first().json || {}; } catch (e) {}
    const lead = String(inp.Client || (merged && merged.cliente) || '').replace('@s.whatsapp.net', '');
    const nomeCliente = String((merged && merged.nome_do_cliente) || '').trim();
    // cliente de teste (harness de QA, numero de teste do Lucca) nunca acorda o grupo
    const ehTeste = /^QA[_-]?HARNESS/i.test(lead) || /^QA[_-]?HARNESS/i.test(nomeCliente)
      || lead.replace(/\D/g, '') === '<telefone>';
    const detalhe = pescarMensagem(merged && (merged.raw_output || merged.mensagem)) || desescapa(merged && merged.raw_output);
    const item = [inp.Modelo, (inp.Quantidade || 1) + ' un', m2(inp.Largura) + ' x ' + m2(inp.Altura), inp.Tecido]
      .map(x => String(x == null ? '' : x).trim()).filter(Boolean).join(' · ');
    const texto = montarAviso({
      nome: /^QA[_-]?HARNESS/i.test(nomeCliente) ? '' : nomeCliente,
      telefone: lead,
      situacao: 'Stella não conseguiu cotar',
      resumo: item + (detalhe ? ' — ' + detalhe : ''),
    });
    if (ehTeste) {
      console.log('aviso de falha de calculo suprimido (cliente de teste): ' + lead);
    } else {
      await this.helpers.httpRequest({ method: 'POST', url: 'https://lucca.uazapi.com/send/text',
        headers: { token: '<removido>', 'Content-Type': 'application/json' },
        body: { number: '<grupo>@g.us', text: texto, linkPreview: false, track_source: 'n8n-roteador-erro' }, json: true, timeout: 15000 });
    }
  } catch (e) { console.log('alerta erro calculadora falhou: ' + (e && e.message)); }
  return [{
    json: {
      erro: true,
      mensagem: 'Nao foi possivel calcular este orcamento agora. NAO invente valor, NAO ofereca visita tecnica e NAO empurre outro assunto. Diga em UMA frase curta que vai confirmar esse valor e retorna, e siga a conversa com naturalidade.',
    }
  }];
}

// Dinheiro em portugues, feito aqui e nao pelo agente: "R$ 4.026,80", nunca "R$ 4026.80".
function brl(v) {
  const n = Math.round(Number(v || 0) * 100) / 100;
  const p = n.toFixed(2).split('.');
  return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
}

if (opcionais.bando) opcionais.bando.valor_fmt = brl(opcionais.bando.valor);
if (opcionais.instalacao && opcionais.instalacao.valor) {
  opcionais.instalacao.valor_fmt = brl(opcionais.instalacao.valor);
}

return [{
  json: {
    valor: valor,
    valor_fmt: brl(valor),          // USE ESTE no orcamento — ja vem formatado
    opcionais: opcionais,
    modo_economico: eco.modo_economico === true,
    tecido_usado: eco.modo_economico === true ? String(eco.Tecido || '') : '',
    medida: medida,             // medida.texto pronto para a linha 'Medida da persiana' do orcamento
    // cortina devolve um pacote extra (parcelado/avista/prazo) — repassa inteiro pro agente
    ...(merged.extras ? { cortina: merged.extras } : {}),
  }
}];

  },
  "crm::code_merge | preservar_crm": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Preserva dados já coletados no CRM:
// - extração vazia NUNCA apaga um valor já salvo (conversa pode ter saído da janela de memória)
// - status_lead NUNCA regride no funil
// - resumo_conversa sempre usa o mais recente quando veio preenchido
const ext = $input.first().json.output || {};
const atual = ($('Update a row').first() || {}).json || {};
const campos = ['nome','resumo_conversa','modelo_interesse','ambiente','medidas_coletadas',
                'quantidade','tecido_cor','acabamento_desejado','precisa_instalacao',
                'ultimo_valor_cotado','endereco_cep','data_medicao_instalacao','cidade','tipo_imovel','orcamento_aceito',
                'urgencia','objecoes','gatilhos','ja_e_cliente','tipo_contato','origem_bruta','status_motivo','precisa_humano','humano_motivo','notas_pessoais'];
const m = {};
for (const c of campos) {
  const novo = (ext[c] ?? '').toString().trim();
  const antigo = (atual[c] ?? '').toString().trim();
  m[c] = novo !== '' ? novo : antigo;
}
const sNovo = parseInt(ext.status_lead) || 0;
const sAntigo = parseInt(atual.status_lead) || 0;
m.status_lead = String(Math.max(sNovo, sAntigo) || 1);
// Opt-out e TRAVA: uma vez que o cliente pediu para nao ser procurado, nunca volta atras.
// So "Sim" explicito liga; o valor ja gravado no CRM sempre vence uma extracao vazia.
const jaOptou = atual.followup_optout === true || String(atual.followup_optout) === 'true';
m.followup_optout = jaOptou || String(ext.nao_quer_followup ?? '').trim().toLowerCase() === 'sim';

// O agente devolve a data ja em ISO (ele tem a data de hoje no prompt). Aqui o codigo
// julga: so passa data real, no futuro e a no maximo ~4 meses. Provado em teste_juiz_data.cjs.
const julgarData = (bruto) => {
  const s = String(bruto == null ? '' : bruto).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const dt = new Date(s + 'T12:00:00Z');
  if (isNaN(dt.getTime())) return '';
  if (dt.toISOString().slice(0, 10) !== s) return '';   // pega 31/02 virando 03/03
  const hoje = new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00Z');
  const dias = Math.round((dt - hoje) / 86400e3);
  if (dias < 0 || dias > 120) return '';
  return s;
};
// Trava, mas SUBSTITUIVEL: uma data ja combinada nao se perde numa conversa que nao fale de
// prazo — mas se o cliente remarcar, a data nova vence.
const dataNova = julgarData(ext.retomar_em);
const dataAntiga = atual.retomar_em ? String(atual.retomar_em).slice(0, 10) : '';
m.retomar_em = dataNova || dataAntiga;
m.retomar_motivo = dataNova
  ? String(ext.retomar_motivo || '').trim().slice(0, 120)
  : (m.retomar_em ? String(atual.retomar_motivo || '') : '');

return [{ json: { output: m } }];

  },
  "crm::code_score | filtro_de_lead": async function ($, $input, $getWorkflowStaticData, Date, console) {
// ===== FILTRO DE LEAD — pontuacao deterministica 0-100 =====
// O agente EXTRAI os dados; aqui o codigo JULGA. Nada de LLM decidindo prioridade.
// Nunca pode quebrar o CRM: tudo em try/catch, sempre devolve o item.
const out = { ...((($input.first() || {}).json || {}).output || {}) };

const norm = (s) => (s === null || s === undefined ? '' : String(s))
  .normalize('NFD').replace(new RegExp('[' + String.fromCharCode(768) + '-' + String.fromCharCode(879) + ']', 'g'), '').toLowerCase();

// --- 1) reconstruir a conversa (defensivo: formato da memoria pode variar) ---
let conversa = '';
let msgsCliente = 0;
// A memoria guarda pares {human, ai}. So o texto DO CLIENTE conta:
// se somassemos a fala da Stella, uma pergunta dela ("quer parcelar?") viraria sinal de compra.
const soCliente = (txt) => {
  const i = txt.indexOf('MENSAGEM DO CLIENTE AGORA:');
  let t = i > -1 ? txt.slice(i + 26) : txt;
  // 18/08: tirar prefixos de SISTEMA que carregam texto da Stella dentro do turno do cliente
  // ([INTERRUPÇÃO ... «...»], [o cliente respondeu CITANDO ... "..."], [MIDIA...], [cliente enviou...]).
  // Sem isso, um 'fechado, vamos nela!' da Stella virava quer_fechar=true -> etiqueta humano -> Stella muda.
  t = t.replace(/\[[^\]]*«[^»]*»[^\]]*\]/g, ' ');            // blocos com «...» (interrupcao)
  t = t.replace(/\[o cliente respondeu[^\]]*\]/gi, ' ');      // citacao (o texto citado fica fora)
  t = t.replace(/\[[A-ZÇÃÕÉÍÓÚÂÊÔ_ ]{4,}[^\]]*\]/g, ' ');       // [INTERRUPÇÃO...], [MIDIA...], [SISTEMA...]
  t = t.replace(/LEGENDA QUE O CLIENTE ESCREVEU JUNTO COM A FOTO:/g, ' ');
  return t;
};
try {
  const vistos = new Set();
  for (const it of $('Chat Memory Manager').all()) {
    const arr = ((it || {}).json || {}).messages;
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || typeof m !== 'object') continue;
      let txt = '';
      if (typeof m.human === 'string') {
        txt = m.human;                                  // formato par {human, ai}
      } else {                                          // formatos alternativos: so o que for do cliente
        const papel = norm(m.type || m.role || (Array.isArray(m.id) ? m.id[m.id.length - 1] : ''));
        if (papel.indexOf('human') === -1 && papel.indexOf('user') === -1) continue;
        txt = m.content || m.text || (m.kwargs && m.kwargs.content) || '';
      }
      if (!txt) continue;
      txt = soCliente(String(txt));
      const chave = txt.slice(0, 80);
      if (vistos.has(chave)) continue;                  // o no devolve varios itens repetidos
      vistos.add(chave);
      conversa += ' ' + txt;
      msgsCliente++;
    }
  }
} catch (e) { /* segue so com o resumo */ }
conversa = norm(conversa + ' ' + (out.resumo_conversa || ''));
if (!msgsCliente) msgsCliente = Math.min(20, Math.round(conversa.length / 220));

const tem = (re) => re.test(conversa);
const campo = (c) => norm(out[c]).trim();
const preenchido = (c) => {
  const v = campo(c);
  return v !== '' && v !== 'nao informado' && v !== 'nao' && v !== 'vazio' && v !== 'null';
};

const REGIAO = ['rio preto', 'mirassol', 'bady bassitt', 'cedral', 'guapiacu', 'ipigua', 'onda verde',
  'potirendaba', 'uchoa', 'tanabi', 'neves paulista', 'monte aprazivel', 'nova granada', 'jose bonifacio',
  'catanduva', 'olimpia', 'votuporanga', 'jaci', 'balsamo', 'nova alianca', 'palestina', 'icem',
  'mendonca', 'adolfo', 'planalto', 'bady', 'sao jose do rio preto'];
const LONGE = ['sao paulo', 'campinas', 'ribeirao preto', 'rio de janeiro', 'belo horizonte', 'curitiba',
  'porto alegre', 'salvador', 'recife', 'fortaleza', 'brasilia', 'manaus', 'goiania', 'santos', 'sorocaba',
  'bauru', 'araraquara', 'uberlandia', 'londrina', 'maringa', 'florianopolis', 'vitoria', 'natal',
  'joao pessoa', 'maceio', 'belem', 'cuiaba', 'campo grande', 'portugal', 'estados unidos'];

const RE_PAGAMENTO = /(parcel|cartao|pix|forma de pagamento|a vista|quantas vezes|boleto|financia|entrada de|sinal de)/;
const RE_PRAZO = /(prazo|quanto tempo|quando fica pronto|em quantos dias|demora|entrega em|ate dia|ate o dia|preciso para|preciso pra|urgente|com pressa|mudanca|mudar de casa|reforma|obra|casamento|vou receber visita)/;
const RE_AGENDAR = /(agendar|marcar|medicao|medir|visita|pode vir|quando voces vem|instalar quando|manda o tecnico)/;
const RE_FECHAR = /(vou fechar|quero fechar|vamos fechar|pode fazer|manda o pix|pode emitir|pode gerar|ta aprovado|aprovado|fechado)/;
const RE_FOTO = /(\[imagem|\[foto|enviou uma imagem|segue a foto|mandei a foto|te mandei a imagem)/;
const RE_REVENDA = /(revend|lojista|atacado|tabela de custo|sou do ramo|represento|distribuid|parceria comercial|quanto voces pagam)/;
const RE_PESQUISA = /(so pesquisando|so uma pesquisa|por curiosidade|so queria saber|to so vendo|estou so vendo|depois eu vejo|sem pressa|ano que vem|so uma ideia|so uma base|so pra ter uma nocao)/;
const RE_VENDEDOR = /(ofereco|nossa empresa oferece|marketing digital|impulsionar|assessoria|trafego pago|te ajudar a vender|sistema de gestao)/;
const RE_JA_CLIENTE = /(ja comprei|ja sou cliente|comprei ai|comprei com voces|comprei na sombrear|voces instalaram aqui)/;

// --- ORIGEM DO LEAD: o agente traz o texto cru, aqui o codigo normaliza ---
// O dash so entende este vocabulario: google | instagram | facebook | site | indicacao | direto.
// Se ninguem detectar nada, PRESERVA o que ja estava la (pode ter sido marcado na mao no dash).
let origemAtual = '';
try { origemAtual = String((($('Update a row').first() || {}).json || {}).origem || '').trim(); } catch (e) { }
const bruta = String(out.origem_bruta || '').trim();
let origem = origemAtual;
if (bruta) {
  const b = norm(bruta);
  if (/(google|pesquis|busqu|procur.*internet)/.test(b)) origem = 'google';
  else if (/(instagram|insta|stories|reels)/.test(b)) origem = 'instagram';
  else if (/(facebook|face|fb\b)/.test(b)) origem = 'facebook';
  else if (/(site|website|pagina de voces)/.test(b)) origem = 'site';
  else if (/(indic|amig|conhecid|parente|vizinh|falou de voces|me passou o contato)/.test(b)) origem = 'indicacao';
  else if (/(passei na frente|passando|vi a loja|conheco a loja|ja sou cliente|ja comprei|direto)/.test(b)) origem = 'direto';
}
out.origem = origem;
out.origem_bruta = bruta || String(((($('Update a row').first() || {}).json) || {}).origem_bruta || '');

let score = 0;
const aFavor = [], contra = [];
const add = (p, txt) => { score += p; (p >= 0 ? aFavor : contra).push({ p: Math.abs(p), txt: txt }); };
const topo = (lista, n) => lista.slice().sort((a, b) => b.p - a.p).slice(0, n).map(x => x.txt);

// --- 2) dados essenciais (qualificacao) ---
const FALTA = [];
if (preenchido('nome')) add(5, 'tem nome'); else FALTA.push('nome');
if (preenchido('medidas_coletadas')) add(14, 'passou as medidas'); else FALTA.push('medidas');
if (preenchido('modelo_interesse')) add(8, 'modelo definido'); else FALTA.push('modelo');
if (preenchido('ambiente')) add(5, 'ambiente informado'); else FALTA.push('ambiente');
if (preenchido('cidade')) add(4, 'cidade informada'); else FALTA.push('cidade');
if (preenchido('tecido_cor')) add(4, 'escolheu tecido/cor');
if (preenchido('precisa_instalacao')) add(4, 'definiu instalacao');
if (preenchido('endereco_cep')) add(6, 'passou endereco/CEP');
if (preenchido('data_medicao_instalacao')) add(10, 'ja falou de data de medicao');

// quem entregou quase tudo vale mais que a soma das partes: da pra atender de verdade
const essenciais = 5 - FALTA.length;
if (essenciais === 5) add(12, 'qualificacao completa');
else if (essenciais === 4) add(8, 'qualificacao quase completa');
else if (essenciais === 3) add(4, 'qualificacao parcial');

const qtd = parseInt(campo('quantidade')) || 0;
if (qtd >= 5) add(12, qtd + ' pecas (projeto)');
else if (qtd >= 2) add(7, qtd + ' pecas');

let valor = 0;
try {
  const t = campo('ultimo_valor_cotado').replace(/[^0-9,.]/g, '');
  if (t) valor = parseFloat(t.replace(/\./g, '').replace(',', '.')) || 0;
} catch (e) { }
if (valor >= 3000) add(10, 'ticket alto (R$ ' + Math.round(valor) + ')');
else if (valor >= 1200) add(6, 'ticket medio');

// --- 3) fase do funil ---
const st = parseInt(campo('status_lead')) || 1;
if (st >= 3) add(8, 'ja recebeu orcamento');
if (st >= 4) add(18, 'quer prosseguir apos o orcamento');
if (campo('orcamento_aceito') === 'sim') add(22, 'aceitou o orcamento');
if (campo('orcamento_aceito') === 'nao') add(-12, 'recusou o orcamento');

// --- 4) sinais de compra (regex + o que o agente extraiu) ---
const gat = norm(out.gatilhos);
const obj = norm(out.objecoes);
if (tem(RE_PAGAMENTO) || gat.indexOf('pagamento') > -1 || gat.indexOf('parcel') > -1) add(16, 'perguntou forma de pagamento');
if (tem(RE_AGENDAR) || gat.indexOf('medicao') > -1 || gat.indexOf('visita') > -1) add(16, 'quis agendar medicao/visita');
if (tem(RE_FECHAR)) add(20, 'sinalizou fechamento');
if (tem(RE_PRAZO)) add(12, 'falou de prazo/urgencia');
if (tem(RE_FOTO)) add(8, 'mandou foto do ambiente');
if (campo('ja_e_cliente') === 'sim' || tem(RE_JA_CLIENTE)) add(14, 'ja e cliente da casa');
if (campo('urgencia') === 'alta') add(8, 'urgencia alta');
if (campo('urgencia') === 'baixa') add(-6, 'sem urgencia');

// --- 5) engajamento ---
if (msgsCliente >= 10) add(10, 'conversa longa (' + msgsCliente + ' msgs)');
else if (msgsCliente >= 5) add(6, 'conversa engajada');
else if (msgsCliente >= 3) add(3, 'respondendo bem');
else if (msgsCliente <= 2 && st < 3) add(-8, 'mal respondeu');

// --- 6) regiao ---
const cid = campo('cidade');
let foraRegiao = false;
if (cid) {
  if (REGIAO.some(c => cid.indexOf(c) > -1)) add(8, 'cidade na regiao de atendimento');
  else if (LONGE.some(c => cid.indexOf(c) > -1)) { foraRegiao = true; add(-16, 'fora da regiao de instalacao'); }
}

// --- 7) freios ---
if (tem(RE_PESQUISA)) add(-10, 'disse que so esta pesquisando');
if (obj.indexOf('caro') > -1 || tem(/(achei caro|muito caro|ta caro|salgado)/)) add(-4, 'achou caro');
if (obj.indexOf('concorrente') > -1 || tem(/(mais barato em outro|vi em outro lugar|outra loja fez por)/)) add(-4, 'comparando com concorrente');
if (tem(/(vou pensar|te falo depois|qualquer coisa eu chamo)/)) add(-6, 'adiou a decisao');

// --- 8) descartes ---
let descarte = '';
const tipo = campo('tipo_contato');
if (tem(RE_REVENDA) || tipo.indexOf('revenda') > -1 || tipo.indexOf('lojista') > -1) {
  descarte = 'Revenda/lojista pedindo custo'; score -= 40; contra.push({ p: 40, txt: 'perfil de revenda' });
}
if (tem(RE_VENDEDOR) || tipo.indexOf('fornecedor') > -1 || tipo.indexOf('vendedor') > -1) {
  descarte = 'Nao e cliente: esta oferecendo servico'; score -= 60; contra.push({ p: 60, txt: 'vendedor oferecendo servico' });
}

// --- 9) veredito ---
score = Math.max(0, Math.min(100, Math.round(score)));
let temp;
if (descarte) temp = 'DESCARTE';
else if (score >= 70) temp = 'QUENTE';
else if (score >= 45) temp = 'MORNO';
else if (score >= 20) temp = 'FRIO';
else temp = 'GELADO';

let acao;
if (descarte) acao = descarte + ' — nao priorizar no atendimento.';
else if (campo('orcamento_aceito') === 'sim' || st >= 4) acao = 'FECHAR AGORA: confirmar medicao/instalacao e forma de pagamento.';
else if (temp === 'QUENTE') acao = st >= 3
  ? 'Ligar hoje: recebeu o orcamento e continua engajado.'
  : 'Ligar hoje: tem os dados e a intencao, so falta fechar o orcamento.';
else if (temp === 'MORNO') acao = FALTA.length
  ? 'Retomar pedindo: ' + FALTA.join(', ') + '.'
  : 'Follow-up em 24-48h com algo util (foto de ambiente parecido, amostra de tecido).';
else if (temp === 'FRIO') acao = (FALTA.length && (msgsCliente >= 3 || st >= 2))
  ? 'Retomar pedindo: ' + FALTA.join(', ') + '. Sem isso nao da pra cotar.'
  : 'Follow-up leve em 3 a 5 dias, sem insistir.';
else acao = 'Nao insistir: deixar so no fluxo automatico de follow-up.';
if (foraRegiao) acao = 'ATENCAO: fora da regiao de instalacao. ' + acao;

// --- QUER FECHAR: gatilho do aviso pro grupo da equipe (deterministico) ---
// Tres caminhos independentes; qualquer um vale. Nunca depende so da leitura do LLM.
const sinalizouFechar = tem(RE_FECHAR);
out.quer_fechar = !descarte && (
  st >= 4 ||                                   // o extrator colocou no estagio de handoff
  campo('orcamento_aceito') === 'sim' ||       // aceitou explicitamente
  (sinalizouFechar && st >= 3)                 // falou "vamos fechar" DEPOIS de ver o preco
);
out.quer_fechar_motivo = st >= 4 ? 'lead avancou para o estagio de fechamento'
  : campo('orcamento_aceito') === 'sim' ? 'cliente aceitou o orcamento'
  : (sinalizouFechar && st >= 3) ? 'cliente sinalizou fechamento depois de ver o valor' : '';

out.lead_score = score;
out.lead_temperatura = temp;
out.lead_motivo = (temp + ' (' + score + '/100) · a favor: '
  + (topo(aFavor, 4).join('; ') || 'nada relevante ainda')
  + (contra.length ? ' · contra: ' + topo(contra, 3).join('; ') : '')).slice(0, 480);
out.lead_proxima_acao = acao.slice(0, 300);
out.lead_dados_faltantes = FALTA.join(', ');

return [{ json: { output: out } }];

  },
  "crm::code_chatwoot | preparar": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Espelha o que a IA descobriu para dentro do Chatwoot: dados do contato + etiquetas.
// Sai vazio = nao ha o que sincronizar. Nunca pode quebrar o CRM.
const CW = 'https://n8n-chatwoot.yjlhot.easypanel.host';

let out = {};
try { out = ($('code_score | filtro_de_lead').first().json || {}).output || {}; } catch (e) { }
let row = {};
try { row = $('Update a row').first().json || {}; } catch (e) { }

const v = (k) => String(out[k] == null ? (row[k] == null ? '' : row[k]) : out[k]).trim();

const conta = String(row.id_conta_chatwoot || '').trim();
const contato = String(row.id_lead_chatwoot || '').trim();
const conversa = String(row.id_conversa_chatwoot || '').trim();
if (!conta || !conversa) { console.log('chatwoot: sem ids da conversa, nada a fazer'); return []; }

// ---- 1) atributos do contato (aparecem na barra lateral do atendente) ----
const attrs = {};
const por = {
  lead_temperatura: 'lead_temperatura',
  lead_score: 'lead_score',
  modelo_interesse: 'modelo',
  ambiente: 'ambiente',
  medidas_coletadas: 'medidas',
  tecido_cor: 'tecido',
  quantidade: 'quantidade',
  ultimo_valor_cotado: 'valor_cotado',
  origem: 'origem',
  cidade: 'cidade',
  precisa_instalacao: 'precisa_instalacao',
  lead_proxima_acao: 'proxima_acao',
  lead_dados_faltantes: 'falta_coletar',
  status_motivo: 'situacao',
  notas_pessoais: 'sobre_o_cliente',
  acabamento_desejado: 'acabamento',
  tipo_imovel: 'tipo_imovel',
  objecoes: 'objecoes',
  humano_motivo: 'precisa_humano_por',
};
for (const k of Object.keys(por)) { const val = v(k); if (val) attrs[por[k]] = val; }

// ---- 2) etiquetas ----
// Chatwoot SUBSTITUI a lista inteira ao gravar. Por isso a gente so mexe nas etiquetas
// que sao NOSSAS e preserva qualquer outra que a equipe tenha posto na mao.
const NOSSAS = ['lead-quente', 'lead-morno', 'lead-frio', 'lead-gelado', 'descarte',
  'orcamento-enviado', 'quer-fechar', 'humano'];

const desejadas = [];
const temp = v('lead_temperatura').toLowerCase();
if (temp === 'quente') desejadas.push('lead-quente');
else if (temp === 'morno') desejadas.push('lead-morno');
else if (temp === 'frio') desejadas.push('lead-frio');
else if (temp === 'gelado') desejadas.push('lead-gelado');
else if (temp === 'descarte') desejadas.push('descarte');

if ((parseInt(v('status_lead')) || 0) >= 3) desejadas.push('orcamento-enviado');
if (out.quer_fechar === true) desejadas.push('quer-fechar');

// "humano": os 4 casos de escalacao OU o lead querendo fechar (alguem precisa assumir)
const precisaHumano = v('precisa_humano').toLowerCase() === 'sim' || out.quer_fechar === true;
if (precisaHumano) desejadas.push('humano');

// so chama o Chatwoot se algo mudou desde a ultima vez (evita bater na API a cada mensagem)
const assinatura = desejadas.slice().sort().join(',');
const anterior = String(row.chatwoot_labels || '').trim();
const mudou = assinatura !== anterior;

return [{
  json: {
    url_contato: CW + '/api/v1/accounts/' + conta + '/contacts/' + contato,
    url_labels: CW + '/api/v1/accounts/' + conta + '/conversations/' + conversa + '/labels',
    tem_contato: !!contato,
    body_contato: { name: v('nome') || undefined, custom_attributes: attrs },
    desejadas: desejadas,
    nossas: NOSSAS,
    assinatura: assinatura,
    labels_mudaram: mudou,
    lead_id: row.id || '',
    humano_motivo: v('humano_motivo'),
  }
}];

  },
  "crm::code_chatwoot | juntar etiquetas": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Junta as etiquetas que a IA quer com as que a equipe pos na mao, sem apagar nada de ninguem.
let prep = {};
try { prep = $('code_chatwoot | preparar').first().json || {}; } catch (e) { }
if (!prep.url_labels) return [];

// o GET devolve { payload: ['etiqueta', ...] } — defensivo com os formatos possiveis
let atuais = [];
try {
  const j = $input.first().json || {};
  const p = j.payload || j.data || j;
  if (Array.isArray(p)) atuais = p.map(x => (typeof x === 'string' ? x : (x && x.title) || '')).filter(Boolean);
} catch (e) { }

const nossas = prep.nossas || [];
const desejadas = prep.desejadas || [];

// preserva tudo que NAO e nosso, troca so a nossa parte
// 20/08: 'humano' e 'aguardando-pedido' sao GRUDENTAS — quem decide tirar e uma PESSOA no Chatwoot.
// Sem isso o CRM reescrevia a lista e reativava a IA numa conversa ja passada pro atendimento (visto as 17:34).
const STICKY = ['humano', 'aguardando-pedido', 'aguardando-nome', 'aguardando-cortina'];
const preservadas = atuais.filter(t => nossas.indexOf(t) === -1 || STICKY.indexOf(t) !== -1);
const finais = preservadas.concat(desejadas.filter(t => preservadas.indexOf(t) === -1));

// nada mudou de verdade? nao chama a API a toa
const antes = atuais.slice().sort().join(',');
const depois = finais.slice().sort().join(',');
if (antes === depois) { console.log('chatwoot: etiquetas ja estao corretas'); return []; }

console.log('chatwoot: ' + (antes || '(nenhuma)') + '  ->  ' + depois);
return [{ json: { url_labels: prep.url_labels, labels: finais, assinatura: prep.assinatura, lead_id: prep.lead_id } }];

  },
  "crm::code_aviso | quer_fechar": async function ($, $input, $getWorkflowStaticData, Date, console) {
// ---- formato do aviso pro grupo (Lucca, 17/09): nome, situacao, resumo de uma frase, link ----
// resumo_conversa carrega log bruto colado no FIM: so vale o trecho antes do primeiro "\n["
const avisoPrimeiraFrase = (s) => {
  let t = String(s == null ? '' : s);
  const corte = t.search(/\n\s*\[/);
  if (corte >= 0) t = t.slice(0, corte);
  t = t.replace(/\s+/g, ' ').trim();
  return t.startsWith('[') ? '' : t;
};
const avisoCurta = (s, max = 140) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  const j = c.lastIndexOf(' ');
  return (j > 60 ? c.slice(0, j) : c).replace(/[\s,.;:—-]+$/, '') + '…';
};
// mensagem literal so serve de resumo se disser alguma coisa ("Carlos" sozinho nao diz)
const avisoLiteralUtil = (s) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.split(' ').filter(w => /[A-Za-zÀ-ÿ0-9]{2}/.test(w)).length >= 3 ? t : '';
};
// ---- montarAviso v2 (Lucca, 17/09): *Nome - numero* / *Motivo:* resumo / link ----
const avisoLimpo = (s) => String(s == null ? '' : s).replace(/[*_~]/g, '').replace(/\s+/g, ' ').trim();
const avisoTelefone = (s) => {
  const d = String(s == null ? '' : s).replace(/\D/g, '');
  if (/^55\d{10,11}$/.test(d)) {
    const n = d.slice(4);
    return '(' + d.slice(2, 4) + ') ' + n.slice(0, n.length - 4) + '-' + n.slice(-4);
  }
  return d ? '+' + d : '';
};
const montarAviso = ({ nome, telefone, situacao, resumo, link }) => {
  const cab = [avisoLimpo(nome), avisoTelefone(telefone)].filter(Boolean).join(' - ') || 'Cliente sem nome';
  const r = avisoCurta(avisoLimpo(resumo));
  return '*' + cab + '*\n\n' + [r ? '*' + situacao + ':* ' + r : '*' + situacao + '*', link].filter(Boolean).join('\n');
};

// Aviso pro grupo da equipe quando o lead sinaliza que quer fechar.
// Sai vazio = nao avisa. Nunca pode quebrar o CRM: tudo defensivo.
const CHATWOOT = 'https://chat.pavanello.ia.br';

let cfg = {};
try {
  const linhas = $('config | aviso fechamento').all().map(i => i.json).filter(j => j && j.chave);
  cfg = Object.fromEntries(linhas.map(r => [r.chave, String(r.valor == null ? '' : r.valor).trim()]));
} catch (e) { }

const grupo = cfg.aviso_fechamento_grupo || '';
const ativo = cfg.aviso_fechamento_ativo === '1';   // kill-switch de TODOS os avisos do grupo
// 20/08: aviso_fechamento_instancia era da Evolution. Com a UAZAPI quem define o remetente e o TOKEN do node,
// entao a chave nao e mais lida (linha do banco marcada como OBSOLETA).

let out = {};
try { out = ($('code_score | filtro_de_lead').first().json || {}).output || {}; } catch (e) { }
let atual = {};
try { atual = $('Update a row').first().json || {}; } catch (e) { }

const val = (k) => String(out[k] == null ? (atual[k] == null ? '' : atual[k]) : out[k]).trim();

// ---- dois gatilhos, nesta ordem de prioridade (nunca os dois na mesma rodada) ----
//  A) quer_fechar  -> um aviso por lead, dedup pelo carimbo avisado_fechamento_em
//  B) precisa_humano (4 casos da regra 9.4) -> dedup pela TRANSICAO da etiqueta 'humano':
//     so avisa quando 'humano' ainda NAO estava nas etiquetas da rodada anterior (coluna chatwoot_labels).
//     Sem isso, a etiqueta silenciava a IA e ninguem da equipe ficava sabendo (20/08).
const querFechar = out.quer_fechar === true;
const jaAvisadoFechar = !!String(atual.avisado_fechamento_em || '').trim();
const precisaHumano = String(out.precisa_humano == null ? '' : out.precisa_humano).trim().toLowerCase() === 'sim';
const labelsAntes = String(atual.chatwoot_labels || '').toLowerCase();
const humanoEraEtiqueta = /(^|,)\s*humano\s*(,|$)/.test(labelsAntes);

let tipo = '';
if (querFechar && !jaAvisadoFechar) tipo = 'fechar';
else if (precisaHumano && !humanoEraEtiqueta) tipo = 'humano';

if (!ativo) { console.log('aviso: desligado (aviso_fechamento_ativo != 1)'); return []; }
if (!grupo) { console.log('aviso: grupo nao configurado (aviso_fechamento_grupo vazio)'); return []; }
if (!tipo) {
  console.log('aviso: nada a avisar (quer_fechar=' + querFechar + ' ja_avisado=' + jaAvisadoFechar
    + ' precisa_humano=' + precisaHumano + ' humano_ja_etiquetado=' + humanoEraEtiqueta + ')');
  return [];
}

// ---- link direto da conversa no Chatwoot ----
const conta = String(atual.id_conta_chatwoot || '').trim();
const conversa = String(atual.id_conversa_chatwoot || '').trim();
const link = (conta && conversa)
  ? CHATWOOT + '/app/accounts/' + conta + '/conversations/' + conversa
  : '(conversa ainda sem id do Chatwoot)';

const nome = val('nome') || 'sem nome';
const zap = String(atual.whatsapp || '').trim();
const modelo = val('modelo_interesse');
const ambiente = val('ambiente');
const medidas = val('medidas_coletadas');
const qtd = val('quantidade');
const valorCotado = val('ultimo_valor_cotado');
const origem = val('origem');
const resumo = val('resumo_conversa');
const proxima = val('lead_proxima_acao');
const porque = String(out.quer_fechar_motivo || '').trim();

const texto = montarAviso(tipo === 'humano'
  ? { emoji: '🙋', nome: val('nome'), telefone: zap, situacao: 'Pediu atendimento da equipe',
      resumo: val('humano_motivo') || val('status_motivo'), link }
  : { emoji: '🔥', nome: val('nome'), telefone: zap, situacao: 'Quer fechar',
      resumo: val('status_motivo') || avisoPrimeiraFrase(resumo), link });

return [{
  json: {
    grupo: grupo,
    texto: texto,
    lead_id: atual.id || '',
    tipo: tipo,
    nome: nome,
  }
}];

  },
  "sub-calc-rolo::Code_Calculadora": async function ($, $input, $getWorkflowStaticData, Date, console) {
// 1. Pega os dados do Agente 1 (Investigador de Custos)
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

// FALLBACK: detecta alucinacao 'Calling Calculator with input: {...}'
// Se o agente retornou esse padrao em vez do JSON final, avalia a expressao
// e retorna erro descritivo para rastreio.
const callingMatch = inputData.match(/Calling Calculator with input:\s*\{[^}]*?"input"\s*:\s*"([^"]+)"/);
if (callingMatch && !inputData.includes('"custos"') && !inputData.includes('"responsavel"')) {
  try {
    const expr = callingMatch[1].replace(/[^0-9+\-*/.() ]/g, '');
    const resultado = Function('return ' + expr)();
    if (isFinite(resultado) && resultado > 0) {
      return [{ json: {
        erro: true,
        mensagem: "Agente interrompido antes do JSON final (alucinacao Calculator). Valor parcial: " + resultado.toFixed(2) + ". Reprocesse o item.",
        valor_parcial: resultado,
        expressao_capturada: callingMatch[1]
      }}];
    }
  } catch(e) {}
}

try {
  // Tenta todos os blocos JSON do texto e usa o que tiver a estrutura de custos
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  // Regex greedy para pegar JSON maior tambem
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      // JSON valido de custos precisa ter 'custos' ou 'responsavel' - nao e um call de tool
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  // Se nenhum candidato valido, tenta parse direto
  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

// Guarda de seguranca: se o JSON nao tem estrutura de custos (ex: e um call de Calculator),
// retorna erro para evitar que valores zerados poluam o orcamento.
if (!jsonData.custos && !jsonData.responsavel && jsonData.erro !== true) {
  return [{ json: { erro: true, mensagem: "Output do agente nao contem JSON de custos. Possivel resposta intermediaria capturada." } }];
}

if (jsonData.erro) {
  return [{ json: jsonData }];
}

// 2. Extrai as Variaveis de Custo e Resumo
const qtd = Number(jsonData.quantidade) || 1;
const custoRoloTotal = Number(jsonData.custos?.resumo_custos?.custo_rolo_total) || 0;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoRoloTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}
const custoAcabamentoTotal = Number(jsonData.custos?.resumo_custos?.custo_acabamento_total) || 0;
const custoM2 = Number(jsonData.custos?.resumo_custos?.custo_por_m2) || 0;
const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total) || 0;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo gerado.";

// Determina se vai pro WhatsApp
// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// 3. Matematica de VENDA (Somente se whats == true)
let vendaRolo4x = 0;
let vendaAcabamento4x = 0;

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

// Kit_Box: custo incluido no valor da Rolo (mesmo markup 2.8x)
const acabamentoType = ($('Edit Fields').first().json.Acabamentos || '').toLowerCase().trim();
const isKitBox = acabamentoType === 'kit_box' || acabamentoType === 'kit box';

if (whatsBool) {
  if (isKitBox) {
    vendaRolo4x = arredondarVenda((custoRoloTotal + custoAcabamentoTotal) * 2.8 * 1.06 * 1.06);
    vendaAcabamento4x = 0;
  } else {
    vendaRolo4x = arredondarVenda(custoRoloTotal * 2.8 * 1.06 * 1.06);
    vendaAcabamento4x = arredondarVenda(custoAcabamentoTotal * 2.2 * 1.06 * 1.06);
  }
}

// 4. Formatacao de Moeda Brasileira 'R$ 0.000,00'
function formatarBRL(valor) {
  if (isNaN(valor)) return 'R$ 0,00';
  return 'R$ ' + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 5. Montagem do Objeto Final
return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,

    // Custos Formatados
    custos: {
      rolo_total: formatarBRL(custoRoloTotal),
      acabamento_total: formatarBRL(custoAcabamentoTotal),
      custo_por_m2: formatarBRL(custoM2),
      instalacao: formatarBRL(instalacaoTotal)
    },

    // Valores de Venda Formatados
    kit_box_incluso_na_rolo: isKitBox && custoAcabamentoTotal > 0,
    vendas: {
      rolo_4x: formatarBRL(vendaRolo4x),
      acabamento_4x: formatarBRL(vendaAcabamento4x),
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-rolo::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-rolo::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-rolo::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// custo real da loja (producao terceirizada) = tabela x custo_parceiro; venda NAO muda
let FATOR_PARCEIRO = 1.4;
try { const _p = $('code_dados | resolver_precos').first().json.custo_parceiro;
      if (Number(_p) > 0) FATOR_PARCEIRO = Number(_p); } catch (e) {}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal * FATOR_PARCEIRO,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-rolo::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo (bloco "CUSTOS JA CALCULADOS — PROIBIDO
// RECALCULAR"); o agente só copiava os números pro envelope JSON. Um modelo
// de linguagem custando dinheiro e 15-50s pra fazer copy-paste — e foi este
// caminho que parou a loja quando a cota do Gemini estourou (14/08/2026).
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);

// DADO INDISPONIVEL -> mesmo JSON de erro que o agente devolvia
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'Rolo', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(),
          quantidade: qtd };
} else {
  // pares chave=valor numéricos que o resolver imprime (toFixed => ponto decimal)
  const kv = {};
  for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
  const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
  const tecido = String(tecidoEsc || d.Tecido || '').toUpperCase();
  // regra da "Nomenclatura Comercial" do prompt antigo, ao pé da letra
  const nomenclatura = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(tecido) ? 'Blackout'
                     : /SCREEN|TELA|SOLAR/.test(tecido) ? 'Tela Solar' : 'Decorativo';
  const partes = [];
  if (kv.largura_usada != null) partes.push(`tecido largura_usada=${kv.largura_usada.toFixed(2)}m`);
  const mFer = bloco.match(/FERRAGEM[^\n]*tubo\s*(\d+)/i);
  if (mFer) partes.push(`ferragem tubo ${mFer[1]}mm`);
  const mAviso = bloco.match(/- ATENCAO[^\n]*/);
  const resumo = `Custos copiados do bloco pre-calculado (${partes.join(', ') || 'sem detalhes'}).`
    + (mAviso ? ' ' + mAviso[0].slice(2) : '')
    + (bloco.includes('PROMOCAO ATIVA') ? ' ' + (bloco.match(/- PROMOCAO ATIVA[^\n]*/) || [''])[0].slice(2) : '');

  out = {
    responsavel: d.Responsavel, linha: 'Rolo', cliente: d.Cliente,
    whats: String(d.Whats), erro: false, quantidade: qtd,
    nomenclatura_comercial: nomenclatura,
    resumo_execucao: resumo,
    custos: {
      tecido_unitario: kv.custo_tecido_unitario ?? 0,
      ferragem_unitario: kv.custo_ferragem_unitario ?? 0,
      acabamento_unitario: kv.custo_acabamento_unitario ?? 0,
      resumo_custos: {
        custo_rolo_total: kv.custo_rolo_total ?? 0,
        custo_por_m2: kv.custo_por_m2 ?? 0,
        custo_acabamento_total: kv.custo_acabamento_total ?? 0,
        instalacao_total: Number(d.preco_instalacao_total ?? 0),
      },
    },
  };
}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-rolo::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_dados | resolver_precos — lookups deterministicos no banco (substitui Buscar_Planilha)
const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0;

// menor valor da lista que seja >= alvo (empate = exato)
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

// ---- TECIDO ----
let tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(ped.Tecido));
let semLargura = null;
let tecidoResolvido = '';
if (!tecs.length) {
  // v2 (18/08): FAMILIA/PREFIXO antes do tipo — "SCREEN 1%" / "BK LINHO" / "SCREEN 3% BEGE " → tecidos cujo nome
  // COMECA com o pedido (qualquer cor/variante); escolhe o mais em conta da familia para a largura.
  // Antes "SCREEN 1%" caia no tipo TELA_SOLAR e virava SCREEN 3% (mais barato do tipo) — preco errado.
  const alvoFam = norm(ped.Tecido);
  const familiaTodas = alvoFam.length >= 3 ? all('supa_tecidos').filter(t => norm(t.nome).startsWith(alvoFam)) : [];
  const familia = familiaTodas.filter(t => Number(t.largura) >= L - 1e-9);
  if (!familia.length && familiaTodas.length) semLargura = familiaTodas;   // existe, mas nao nessa largura
  if (familia.length) {
    const melhorPorNome = {};
    for (const t of familia) {
      const k = norm(t.nome);
      if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
    }
    const ranked = Object.values(melhorPorNome).sort((a, b) =>
      (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)) || norm(a.nome).localeCompare(norm(b.nome)));
    const escolhido = ranked[0];
    tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
    tecidoResolvido = escolhido.nome;
  }
}
if (!tecs.length) {
  // o cliente costuma falar o TIPO ("blackout", "bk", "tela solar", "voil") e nao o nome do tecido.
  const alvo = norm(ped.Tecido);
  const tipoAlvo = /BLACKOUT|BLECAUTE|BK/.test(alvo) ? 'BLACKOUT'
                 : /TELA|SCREEN|SOLAR/.test(alvo) ? 'TELA_SOLAR'
                 : /DECORATIV|TRANSLUC|TRANSLÚC|VOIL|VOAL/.test(alvo) ? 'DECORATIVO' : '';
  if (tipoAlvo) {
    const doTipoTodas = all('supa_tecidos').filter(t => norm(t.tipo).startsWith(tipoAlvo));  // tela_solar_1/_3 (T2, 19/08)
    const doTipo = doTipoTodas.filter(t => Number(t.largura) >= L - 1e-9);
    if (!doTipo.length && doTipoTodas.length && !semLargura) semLargura = doTipoTodas;
    if (doTipo.length) {
      // mais barato do tipo para esta largura (mesmo criterio do modo economico)
      const melhorPorNome = {};
      for (const t of doTipo) {
        const k = norm(t.nome);
        if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
      }
      const ranked = Object.values(melhorPorNome).sort((a, b) =>
        (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)));
      const escolhido = ranked[0];
      tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
      tecidoResolvido = escolhido.nome;
    }
  }
}
if (!tecs.length && semLargura) {
  // 18/08: o tecido EXISTE, so nao ha rolo com essa largura — devolver o motivo real (a Stella oferece dividir em pecas)
  const lgsF = [...new Set(semLargura.map(t => Number(t.largura)))].sort((a, b) => a - b);
  const maxF = lgsF[lgsF.length - 1];
  const pecas = Math.max(2, Math.ceil(L / maxF));
  indisponivel = `LARGURA: o tecido "${ped.Tecido}" existe, mas nao ha rolo com largura >= ${f2(L)} (larguras: ${lgsF.map(f2).join(' / ')}; maxima ${f2(maxF)}). Nessa largura a persiana precisa ser feita em ${pecas} pecas — sugira ao cliente cotar ${pecas} pecas de ${f2(L / pecas)} de largura cada (mesma altura).`;
} else if (!tecs.length) {
  indisponivel = `Tecido "${ped.Tecido}" nao encontrado no banco de precos.`;
} else {
  const lgs = tecs.map(t => Number(t.largura));
  const lg = up(lgs, L);
  if (lg == null) {
    indisponivel = `Tecido "${ped.Tecido}": nenhuma largura disponivel >= ${f2(L)} (disponiveis: ${lgs.sort((a,b)=>a-b).map(f2).join(' / ')}).`;
  } else {
    const t = tecs.find(x => Math.abs(Number(x.largura) - lg) < 1e-9);
    largUsadaTec = lg; precoM2Tec = Number(t.preco);
    if (tecidoResolvido) linhas.push(`- ATENCAO: o cliente pediu "${ped.Tecido}" (tipo generico). Tecido escolhido: "${tecidoResolvido}" (a opcao mais em conta desse tipo para a medida). Use ESSE nome no orcamento e diga ao cliente qual tecido foi considerado.`);
    linhas.push(`- TECIDO "${tecidoResolvido || ped.Tecido}": largura_usada=${f2(lg)} (menor disponivel >= ${f2(L)}), preco_m2=${f2(t.preco)}`);
    if (t.em_promocao === true || String(t.em_promocao) === 'true') {
      const fim = t.promo_fim ? String(t.promo_fim).slice(0, 10).split('-').reverse().join('/') : '';
      linhas.push(`- PROMOCAO ATIVA no tecido \"${ped.Tecido}\"${fim ? ' valida ate ' + fim : ''}: de R$ ${f2(t.preco_cheio).replace('.', ',')} por R$ ${f2(t.preco).replace('.', ',')} (${Number(t.desconto_pct) || 0}% OFF — uso interno, NAO repassar numeros ao cliente). O calculo ja usa o preco promocional ${f2(t.preco)}. COPIE esta linha inteira no resumo_execucao.`);
    }
  }
}

// ---- FERRAGEM (tubo pela regra + linha exata da curva) ----
let esp = (L >= 2.51 || A >= 3.01) ? 50 : (L >= 1.71 || A >= 1.41) ? 38 : 32;
const cor = norm(ped['Cor Ferragem']).includes('PRET') ? 'PRETA' : 'BRANCA';
// A loja so trabalha ferragem PRETA no tubo 38mm (nao existe 32 nem 50 em preto)
let obsFerragem = '';
if (cor === 'PRETA' && !indisponivel) {
  if (esp === 50) {
    indisponivel = `Ferragem PRETA nao e fabricada para esta medida (${f2(L)}m x ${f2(A)}m exige tubo 50mm, que so existe em BRANCO). Ofereca ao cliente a MESMA persiana com ferragem BRANCA — de forma gentil, nao como erro.`;
  } else if (esp === 32) {
    esp = 38;
    obsFerragem = ' [preta: a loja so trabalha tubo 38mm, entao a ferragem usada foi a 38]';
  }
}
const fam = all('supa_ferragem_familias').find(f => f.familia === 'ROLO' && f.cor === cor && Number(f.espessura) === esp);
if (!indisponivel) {
  if (!fam) {
    indisponivel = `Familia de ferragem ROLO ${cor} ${esp} nao encontrada.`;
  } else {
    const escada = all('supa_ferragem_escada').filter(e => e.familia === 'ROLO' && e.cor === cor && Number(e.espessura) === esp);
    let custoF = null, lgF = null;
    if (escada.length > 0) {
      lgF = up(escada.map(e => e.largura), L);
      if (lgF != null) custoF = Number(escada.find(e => Math.abs(Number(e.largura) - lgF) < 1e-9).custo);
    } else {
      const comps = all('supa_ferragem_componentes').filter(c => c.familia === 'ROLO' && c.cor === cor && Number(c.espessura) === esp);
      const ml = comps.filter(c => c.tipo_custo === 'por_metro').reduce((s, c) => s + Number(c.valor), 0);
      const fixo = comps.filter(c => c.tipo_custo === 'fixo').reduce((s, c) => s + Number(c.valor), 0);
      const grade = [];
      for (let x = Number(fam.larg_min); x <= Number(fam.larg_max) + 1e-9; x += Number(fam.passo)) grade.push(Math.round(x * 100) / 100);
      lgF = up(grade, L);
      if (lgF != null) custoF = Math.round((ml * lgF + fixo + 1e-9) * 100) / 100;
    }
    if (custoF == null) {
      indisponivel = `Ferragem ROLO ${cor} ${esp}: largura ${f2(L)} acima do maximo da tabela.`;
    } else {
      custoEstruturaUnit = Number(custoF);
      linhas.push(`- FERRAGEM ROLO ${cor} ${esp} (tubo ${esp}mm pela regra de medidas), linha largura=${f2(lgF)}: custo_ferragem_unitario=${f2(custoF)}${obsFerragem}`);
    }
  }
}

// ---- ACABAMENTO ----
const acab = norm(ped.Acabamentos);
if (!indisponivel) {
  if (!acab || acab === 'SEM' || acab === 'NENHUM') {
    linhas.push('- ACABAMENTO: nenhum. custo_acabamento_unitario = 0.');
  } else if (acab.includes('KIT') || acab.includes('BOX')) {
    // Kit Box calculado aqui (sem Calculator): 5 itens da tabela
    custoAcabUnit = L * 88.70 + 20.30 + (L + 2 * A) * 30.00 + 12.28 + (4 * A) * 0.82;
    linhas.push(`- ACABAMENTO Kit Box JA CALCULADO (nao use Calculator, nao recalcule): custo_acabamento_unitario=${custoAcabUnit.toFixed(4)}`);
  } else if (acab.includes('BANDO') || acab.includes('BANDÔ')) {
    const corB = acab.includes('PRET') ? 'PRETO' : 'BRANCO';
    const p = all('supa_bandos_params').find(x => x.cor === corB) || { preco_metro: 0, par: 0, cd1: 0, cd2: 0 };
    const bs = all('supa_bandos').filter(b => b.cor === corB && Number(b.largura) > 0);
    const lgB = up(bs.map(b => b.largura), L);
    if (lgB == null) {
      indisponivel = `Bando ${corB}: nenhuma largura >= ${f2(L)}.`;
    } else {
      const b = bs.find(x => Math.abs(Number(x.largura) - lgB) < 1e-9);
      const preco = Number(b.largura) * Number(p.preco_metro) + Number(b.qtd_cd ?? 0) * (Number(p.cd1) + Number(p.cd2)) + Number(p.par);
      custoAcabUnit = preco;
      linhas.push(`- ACABAMENTO BANDO ${corB} (largura ${f2(lgB)}): custo_acabamento_unitario=${f2(preco)}`);
    }
  } else if (acab.includes('BARRA') || acab.includes('NIVELADORA')) {
    const params = all('supa_parametros');
    const pv = (chave, padrao) => { const p = params.find(x => x.chave === chave); return p ? Number(p.valor) : padrao; };
    const faixas = all('supa_barra_faixas').sort((a, b) => Number(a.largura_min) - Number(b.largura_min));
    const metro = pv('barra_preco_metro', 14.4), presilha = pv('barra_preco_presilha', 0.45);
    const grade = [];
    for (let x = 1.0; x <= 6.0 + 1e-9; x += 0.1) grade.push(Math.round(x * 100) / 100);
    const lgN = up(grade, L);
    let q = faixas[0] ? Number(faixas[0].qtd_presilhas) : 2;
    for (const fx of faixas) if (lgN >= Number(fx.largura_min)) q = Number(fx.qtd_presilhas);
    const preco = Math.round((metro * lgN + presilha * q + 1e-9) * 100) / 100;
    custoAcabUnit = preco;
    linhas.push(`- ACABAMENTO BARRA NIVELADORA (largura ${f2(lgN)}): custo_acabamento_unitario=${f2(preco)}`);
  } else {
    linhas.push(`- ACABAMENTO "${ped.Acabamentos}": nao reconhecido. custo_acabamento_unitario = 0 e registre no resumo_execucao.`);
  }
}


// ---- TOTAIS JA CALCULADOS (deterministico; o agente NAO pode recalcular) ----
if (!indisponivel) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const alturaUsada = A + 0.20;
  const areaM2 = largUsadaTec * alturaUsada;
  const custoTecUnit = areaM2 * precoM2Tec;
  // aproveitamento (igual ao simulador do dash): pecas da MESMA largura que cabem lado a lado
  // no rolo dividem o corte — o tecido e cobrado uma vez por fileira, nao uma vez por peca
  const pecasPorFileira = Math.max(1, Math.floor((largUsadaTec + 1e-9) / L));
  const fileiras = Math.ceil(QTD / pecasPorFileira);
  const custoTecTotal = custoTecUnit * fileiras;
  if (fileiras < QTD) linhas.push(`- APROVEITAMENTO DE TECIDO: ${pecasPorFileira} pecas de ${f2(L)} cabem lado a lado no rolo de ${f2(largUsadaTec)} -> ${fileiras} corte(s) de tecido em vez de ${QTD}. Ja considerado nos totais.`);
  const baseUnit = custoTecUnit + custoEstruturaUnit;
  linhas.push(`- AREA JA CALCULADA: altura_usada=${alturaUsada.toFixed(4)}, area_m2=${areaM2.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_tecido_unitario=${custoTecUnit.toFixed(4)}`);
  linhas.push(`    custo_rolo_total=${(custoTecTotal + custoEstruturaUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_acabamento_total=${(custoAcabUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2=${((custoTecTotal / QTD + custoEstruturaUnit) / (L * A)).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;

const _pp = all('supa_parametros').find(p => p.chave === 'custo_parceiro');
const _fator = _pp && Number(_pp.valor) > 0 ? Number(_pp.valor) : 1.4;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco, custo_parceiro: _fator }) }];

  },
  "sub-calc-rolo-motorizado::Code_Calculadora": async function ($, $input, $getWorkflowStaticData, Date, console) {
// 1. Pega os dados do Agente 1 (Rolo Motorizado)
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed; break;
      }
    } catch (e) {}
  }
  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

const qtd = Number(jsonData.quantidade) || 1;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo gerado.";
const modeloComercial = jsonData.nomenclatura_comercial || "Rolo Motorizado";

// Extrai Custos da IA
const custoPersianaBase = Number(jsonData.custos?.resumo_custos?.custo_rolo_base_total) || 0;
const custoMotorizacao  = Number(jsonData.custos?.resumo_custos?.custo_motorizacao_total) || 0;
const custoAcabamento   = Number(jsonData.custos?.resumo_custos?.custo_acabamento_total) || 0;
const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// CINTO DE SEGURANCA: custos zerados = agente nao retornou dados validos
if (custoPersianaBase === 0 && custoMotorizacao === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}

// FAIL-LOUD (2026-08-27, mesma trava que ja existe no Orcamentos desde 14/07): base
// calculada mas motorizacao zerada = regras do motor ausentes/erradas. Recusar
// explicitamente em vez de cotar motor de graca sem avisar ninguem.
if (custoPersianaBase > 0 && custoMotorizacao === 0) {
  return [{ json: { erro: true, mensagem: "Motorizacao zerada (regras do motor pendentes) - fazer este orcamento manualmente." } }];
}

const custoPersianaTotal = custoPersianaBase + custoMotorizacao;
// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// Matematica de VENDA
function arredondarVenda(valor) { return Math.ceil(valor * 10) / 10; }

let vendaPersianaBase4x = 0;
let vendaMotorizacao4x  = 0;
let vendaAcabamento4x   = 0;

if (whatsBool) {
  vendaPersianaBase4x = arredondarVenda(custoPersianaBase * 2.8 * 1.06 * 1.06);
  vendaMotorizacao4x  = arredondarVenda(custoMotorizacao * 2.24);
  vendaAcabamento4x   = arredondarVenda(custoAcabamento * 2.2 * 1.06 * 1.06);
}

const vendaTotalPersianaEmbutida = vendaPersianaBase4x + vendaMotorizacao4x;
const valorTotalVendaProjeto = vendaTotalPersianaEmbutida + vendaAcabamento4x;

function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: modeloComercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    // componentes SEM fator, pro Saida_Para_Agente aplicar o fator certo em cada um
    // (motorizacao 1,45 · resto 1,4) — nomes fora de `custos` e sem sufixo _total de
    // proposito: o loop que acha o custo principal olha so as chaves *_total de `custos`
    _custo_base_tabela: custoPersianaBase,
    _custo_motorizacao_tabela: custoMotorizacao,
    // Padrao unificado com os outros 6 sub-workflows
    custos: {
      rolo_motorizado_total: formatarBRL(custoPersianaTotal),
      acabamento_total:      formatarBRL(custoAcabamento),
      custo_por_m2:          formatarBRL(Number(jsonData.custos?.resumo_custos?.custo_por_m2) || 0),
      instalacao:            formatarBRL(instalacaoTotal)
    },
    vendas: {
      rolo_motorizado_4x: formatarBRL(vendaTotalPersianaEmbutida),
      acabamento_4x:      formatarBRL(vendaAcabamento4x),
      instalacao:         formatarBRL(instalacaoTotal)
    },
    // Mantido para compatibilidade com Stella (Basic LLM Chain)
    valores_para_cliente: {
      valor_total_persianas: formatarBRL(vendaTotalPersianaEmbutida),
      valor_acabamentos:     formatarBRL(vendaAcabamento4x),
      valor_total_projeto:   formatarBRL(valorTotalVendaProjeto),
      valor_instalacao:      formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-rolo-motorizado::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-rolo-motorizado::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-rolo-motorizado::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// custo real da loja (producao terceirizada) = tabela x custo_parceiro; venda NAO muda
let FATOR_PARCEIRO = 1.4, FATOR_MOTOR = 1.4, FATOR_ACAB = 1.4;
try {
  const _r = $('code_dados | resolver_precos').first().json;
  if (Number(_r.custo_parceiro) > 0) FATOR_PARCEIRO = Number(_r.custo_parceiro);
  FATOR_MOTOR = Number(_r.custo_parceiro_motor) > 0 ? Number(_r.custo_parceiro_motor) : FATOR_PARCEIRO;
  FATOR_ACAB  = Number(_r.custo_parceiro_acabamento) > 0 ? Number(_r.custo_parceiro_acabamento) : FATOR_PARCEIRO;
} catch (e) {}
// cada parte pelo SEU fator; sem os componentes separados, cai no comportamento antigo
const _baseTab  = Number(calc._custo_base_tabela) || 0;
const _motorTab = Number(calc._custo_motorizacao_tabela) || 0;
const _custoReal = (_baseTab > 0 || _motorTab > 0)
  ? (_baseTab * FATOR_PARCEIRO + _motorTab * FATOR_MOTOR)
  : custoPrincipal * FATOR_PARCEIRO;


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   _custoReal,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-rolo-motorizado::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'Persiana Rolo Motorizada', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  const lEst = (bloco.match(/- ESTRUTURA[^\n]*/) || [''])[0];
  const lMot = (bloco.match(/- MOTOR[^\n]*/) || [''])[0];
  const lCtl = (bloco.match(/- CONTROLE[^\n]*/) || [''])[0];
  out = {
    responsavel: d.Responsavel, linha: 'Persiana Rolo Motorizada', cliente: d.Cliente,
    whats: String(d.Whats), erro: false, quantidade: qtd,
    nomenclatura_comercial: cls,
    resumo_execucao: [lEst, lMot, lCtl].filter(Boolean).map(s => s.slice(2)).join(' ') || 'Motorizacao conforme bloco pre-calculado.',
    custos: {
      tecido_unitario: r4(kv.custo_tecido_unitario),
      motorizacao_unitario: r4((kv.custo_estrutura ?? 0) + (kv.custo_motor ?? 0) + (kv.custo_controle ?? 0)),
      acabamento_unitario: r4(kv.custo_acabamento_unitario),
      resumo_custos: {
        custo_rolo_base_total: r4(kv.custo_rolo_base_total),
        custo_motorizacao_total: r4(kv.custo_motorizacao_total),
        custo_por_m2: r4(kv.custo_por_m2),
        custo_acabamento_total: r4(kv.custo_acabamento_total),
        instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-rolo-motorizado::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0, custoControleTotal = 0;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

let tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(ped.Tecido));
let semLargura = null;
let tecidoResolvido = '';
if (!tecs.length) {
  // v2 (18/08): FAMILIA/PREFIXO antes do tipo — "SCREEN 1%" / "BK LINHO" / "SCREEN 3% BEGE " → tecidos cujo nome
  // COMECA com o pedido (qualquer cor/variante); escolhe o mais em conta da familia para a largura.
  // Antes "SCREEN 1%" caia no tipo TELA_SOLAR e virava SCREEN 3% (mais barato do tipo) — preco errado.
  const alvoFam = norm(ped.Tecido);
  const familiaTodas = alvoFam.length >= 3 ? all('supa_tecidos').filter(t => norm(t.nome).startsWith(alvoFam)) : [];
  const familia = familiaTodas.filter(t => Number(t.largura) >= L - 1e-9);
  if (!familia.length && familiaTodas.length) semLargura = familiaTodas;   // existe, mas nao nessa largura
  if (familia.length) {
    const melhorPorNome = {};
    for (const t of familia) {
      const k = norm(t.nome);
      if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
    }
    const ranked = Object.values(melhorPorNome).sort((a, b) =>
      (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)) || norm(a.nome).localeCompare(norm(b.nome)));
    const escolhido = ranked[0];
    tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
    tecidoResolvido = escolhido.nome;
  }
}
if (!tecs.length) {
  // o cliente costuma falar o TIPO ("blackout", "bk", "tela solar", "voil") e nao o nome do tecido.
  const alvo = norm(ped.Tecido);
  const tipoAlvo = /BLACKOUT|BLECAUTE|BK/.test(alvo) ? 'BLACKOUT'
                 : /TELA|SCREEN|SOLAR/.test(alvo) ? 'TELA_SOLAR'
                 : /DECORATIV|TRANSLUC|TRANSLÚC|VOIL|VOAL/.test(alvo) ? 'DECORATIVO' : '';
  if (tipoAlvo) {
    const doTipoTodas = all('supa_tecidos').filter(t => norm(t.tipo).startsWith(tipoAlvo));  // tela_solar_1/_3 (T2, 19/08)
    const doTipo = doTipoTodas.filter(t => Number(t.largura) >= L - 1e-9);
    if (!doTipo.length && doTipoTodas.length && !semLargura) semLargura = doTipoTodas;
    if (doTipo.length) {
      // mais barato do tipo para esta largura (mesmo criterio do modo economico)
      const melhorPorNome = {};
      for (const t of doTipo) {
        const k = norm(t.nome);
        if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
      }
      const ranked = Object.values(melhorPorNome).sort((a, b) =>
        (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)));
      const escolhido = ranked[0];
      tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
      tecidoResolvido = escolhido.nome;
    }
  }
}
if (!tecs.length && semLargura) {
  // 18/08: o tecido EXISTE, so nao ha rolo com essa largura — devolver o motivo real (a Stella oferece dividir em pecas)
  const lgsF = [...new Set(semLargura.map(t => Number(t.largura)))].sort((a, b) => a - b);
  const maxF = lgsF[lgsF.length - 1];
  const pecas = Math.max(2, Math.ceil(L / maxF));
  indisponivel = `LARGURA: o tecido "${ped.Tecido}" existe, mas nao ha rolo com largura >= ${f2(L)} (larguras: ${lgsF.map(f2).join(' / ')}; maxima ${f2(maxF)}). Nessa largura a persiana precisa ser feita em ${pecas} pecas — sugira ao cliente cotar ${pecas} pecas de ${f2(L / pecas)} de largura cada (mesma altura).`;
} else if (!tecs.length) {
  indisponivel = `Tecido "${ped.Tecido}" nao encontrado no banco de precos.`;
} else {
  const lg = up(tecs.map(t => t.largura), L);
  if (lg == null) {
    indisponivel = `Tecido "${ped.Tecido}": nenhuma largura disponivel >= ${f2(L)}.`;
  } else {
    const t = tecs.find(x => Math.abs(Number(x.largura) - lg) < 1e-9);
    largUsadaTec = lg; precoM2Tec = Number(t.preco);
    if (tecidoResolvido) linhas.push(`- ATENCAO: o cliente pediu "${ped.Tecido}" (tipo generico). Tecido escolhido: "${tecidoResolvido}" (a opcao mais em conta desse tipo para a medida). Use ESSE nome no orcamento e diga ao cliente qual tecido foi considerado.`);
    linhas.push(`- TECIDO "${tecidoResolvido || ped.Tecido}": largura_usada=${f2(lg)} (menor disponivel >= ${f2(L)}), preco_m2=${f2(t.preco)}`);
    if (t.em_promocao === true || String(t.em_promocao) === 'true') {
      const fim = t.promo_fim ? String(t.promo_fim).slice(0, 10).split('-').reverse().join('/') : '';
      linhas.push(`- PROMOCAO ATIVA no tecido \"${ped.Tecido}\"${fim ? ' valida ate ' + fim : ''}: de R$ ${f2(t.preco_cheio).replace('.', ',')} por R$ ${f2(t.preco).replace('.', ',')} (${Number(t.desconto_pct) || 0}% OFF — uso interno, NAO repassar numeros ao cliente). O calculo ja usa o preco promocional ${f2(t.preco)}. COPIE esta linha inteira no resumo_execucao.`);
    }
  }
}

if (!indisponivel) {
  const est = all('supa_motor_estrutura').sort((a, b) => Number(a.ordem) - Number(b.ordem));
  const cobre = (faixa, alt) => {
    const f = norm(faixa).replace(/,/g, '.');
    let m = f.match(/AT[EÉ]\s*([\d.]+)/);
    if (m) return alt <= Number(m[1]) + 1e-9;
    m = f.match(/([\d.]+)\s*A\s*([\d.]+)/);
    if (m) return alt >= Number(m[1]) - 1e-9 && alt <= Number(m[2]) + 1e-9;
    return false;
  };
  if (L > 6.0 + 1e-9 || A > 6.0 + 1e-9) {
    indisponivel = `Medidas ${f2(L)} x ${f2(A)} acima do limite 6,00 da estrutura motorizada (orcamento manual).`;
  } else {
    // JUNCAO (regra da dona, 22/08): dois rolos que dividem o MESMO motor usam juncao,
    // e juncao SEMPRE cobra tubo/kit 53mm — independente da medida de cada peca. O
    // pedido sinaliza isso no texto (ex.: "com juncao", "mesmo motor", "motor unico").
    const txtPedido = norm(JSON.stringify(ped));
    const temJuncao = /JUNCAO|JUNCAO|MESMO MOTOR|MOTOR UNICO|UM MOTOR|DIVIDEM MOTOR|COMPARTILH/.test(txtPedido);
    // as duas tabelas da loja (Stella, 24/08): ate 3,00m SEM juncao usa 41; com juncao
    // em qualquer medida, ou acima de 3,00m, usa 53 ("passou de 3,01 tb vamos usar esta").
    const usa53 = temJuncao || L > 3.0 + 1e-9;
    const tabelaAlvo = usa53 ? '53/JUNCAO' : '41/SEM-JUNCAO';
    const estUsavel = est.filter(e => {
      let g = norm(e.grupo ?? '');
      if (!g) { for (let i = est.indexOf(e) - 1; i >= 0; i--) { if (norm(est[i].grupo ?? '')) { g = norm(est[i].grupo); break; } } }
      return g === tabelaAlvo;
    });
    if (!estUsavel.length) {
      indisponivel = `Tabela de estrutura motorizada "${tabelaAlvo}" nao esta cadastrada.`;
    }
    const lgE = up(estUsavel.map(e => e.largura), L);
    const candidatos = estUsavel.filter(e => Math.abs(Number(e.largura) - lgE) < 1e-9);
    const linhaE = candidatos.find(e => cobre(e.alt_faixa, A));
    if (!linhaE) {
      indisponivel = indisponivel || `Estrutura motorizada: nenhuma faixa de altura cobre ${f2(A)} na largura ${f2(lgE)}${temJuncao ? ' (com juncao, so faixa 53mm)' : ''}.`;
    } else {
      let grupo = norm(linhaE.grupo ?? '');
      if (!grupo) {
        for (let i = est.indexOf(linhaE) - 1; i >= 0; i--) {
          if (norm(est[i].grupo ?? '')) { grupo = norm(est[i].grupo); break; }
        }
      }
      const comps = all('supa_motor_componentes');
      const acha = (pred, rot) => {
        const c = comps.find(x => pred(norm(x.item)));
        if (!c) indisponivel = indisponivel || `Componente de motor nao encontrado: ${rot}.`;
        return c;
      };
      // FORCA DO MOTOR (regra da dona, 24/08): vem do PEDIDO (campo Cor Ferragem/Motor),
      // nao da tabela — o `grupo` so tem 6N cadastrado, entao 10N/20N eram inalcancaveis.
      const forca = /\b20N\b/.test(txtPedido) ? '20N'
        : /\b10N\b/.test(txtPedido) ? '10N'
        : txtPedido.includes('WIFI') ? 'WIFI' : '6N';
      const motor = forca === 'WIFI' ? acha(s => s.includes('WIFI'), 'MOTOR WiFi')
        : forca === '20N' ? acha(s => s.includes('20N'), 'MOTOR 20N')
        : forca === '10N' ? acha(s => s.includes('10N'), 'MOTOR 10N')
        : acha(s => s.includes('6N') && !s.includes('16'), 'MOTOR 6N');
      const controle = acha(s => s.includes('CONTROLE 1 CANAL'), 'CONTROLE 1 CANAL');
      const juncao = temJuncao ? acha(s => s.includes('JUNCAO') || s.includes('JUNCAO 53'), 'JUNCAO 53mm') : null;
      if (!indisponivel) {
        linhas.push(`- ESTRUTURA MOTORIZADA (DADOS MOTOR): linha largura=${f2(lgE)}, faixa "${linhaE.alt_faixa}", grupo ${grupo || 'n/d'}: custo_estrutura=${f2(linhaE.valor)}${temJuncao ? ' (faixa 53mm porque o pedido tem juncao)' : ''}`);
        linhas.push(`- MOTOR "${motor.item}" (forca ${forca}): custo_motor=${f2(motor.custo)}`);
        // CONTROLE (regra da dona, 27/08): 1 por PEDIDO, nao por peca -- mesmo criterio
        // do dash ("6 rolos numa parede = 1 controle"). Fica fora do custo por unidade,
        // somado 1 vez so la embaixo em custo_motorizacao_total.
        custoControleTotal = Number(controle.custo);
        linhas.push(`- CONTROLE "${controle.item}": custo_controle=${f2(controle.custo)} (1 por pedido, nao multiplica pela quantidade)`);
        let unit = Number(linhaE.valor) + Number(motor.custo);
        let formula = 'custo_estrutura + custo_motor';
        if (juncao) {
          unit += Number(juncao.custo);
          formula += ' + custo_juncao';
          linhas.push(`- JUNCAO "${juncao.item}": custo_juncao=${f2(juncao.custo)} (cobrada a parte, por peca unida)`);
        }
        custoEstruturaUnit = unit;
        linhas.push(`- custo_motorizacao_unitario (sem controle, que e por pedido) = ${formula} = ${f2(unit)}`);
      }
    }
  }
}

const acab = norm(ped.Acabamentos);
if (!indisponivel) {
  if (!acab || acab === 'SEM' || acab === 'NENHUM') {
    linhas.push('- ACABAMENTO: nenhum. custo_acabamento_unitario = 0.');
  } else if (acab.includes('KIT') || acab.includes('BOX')) {
    linhas.push('- ACABAMENTO Kit Box: se o prompt tiver formula de Kit Box, calcule-a com a Calculator; senao custo_acabamento_unitario = 0.');
  } else if (acab.includes('BANDO') || acab.includes('BANDÔ')) {
    const corB = acab.includes('PRET') ? 'PRETO' : 'BRANCO';
    const p = all('supa_bandos_params').find(x => x.cor === corB) || { preco_metro: 0, par: 0, cd1: 0, cd2: 0 };
    const bs = all('supa_bandos').filter(b => b.cor === corB && Number(b.largura) > 0);
    const lgB = up(bs.map(b => b.largura), L);
    if (lgB == null) {
      indisponivel = `Bando ${corB}: nenhuma largura >= ${f2(L)}.`;
    } else {
      const b = bs.find(x => Math.abs(Number(x.largura) - lgB) < 1e-9);
      const preco = Number(b.largura) * Number(p.preco_metro) + Number(b.qtd_cd ?? 0) * (Number(p.cd1) + Number(p.cd2)) + Number(p.par);
      custoAcabUnit = preco;
      linhas.push(`- ACABAMENTO BANDO ${corB} (largura ${f2(lgB)}): custo_acabamento_unitario=${f2(preco)}`);
    }
  } else if (acab.includes('BARRA') || acab.includes('NIVELADORA')) {
    const params = all('supa_parametros');
    const pv = (chave, padrao) => { const p = params.find(x => x.chave === chave); return p ? Number(p.valor) : padrao; };
    const faixas = all('supa_barra_faixas').sort((a, b) => Number(a.largura_min) - Number(b.largura_min));
    const metro = pv('barra_preco_metro', 14.4), presilha = pv('barra_preco_presilha', 0.45);
    const grade = [];
    for (let x = 1.0; x <= 6.0 + 1e-9; x += 0.1) grade.push(Math.round(x * 100) / 100);
    const lgN = up(grade, L);
    let q = faixas[0] ? Number(faixas[0].qtd_presilhas) : 2;
    for (const fx of faixas) if (lgN >= Number(fx.largura_min)) q = Number(fx.qtd_presilhas);
    linhas.push(`- ACABAMENTO BARRA NIVELADORA (largura ${f2(lgN)}): custo_acabamento_unitario=${f2(metro * lgN + presilha * q)}`);
  } else {
    linhas.push(`- ACABAMENTO "${ped.Acabamentos}": nao reconhecido. custo_acabamento_unitario = 0 e registre no resumo_execucao.`);
  }
}


// ---- TOTAIS JA CALCULADOS (deterministico; o agente NAO pode recalcular) ----
if (!indisponivel) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const alturaUsada = A + 0.20;
  const areaM2 = largUsadaTec * alturaUsada;
  const custoTecUnit = areaM2 * precoM2Tec;
  // aproveitamento (igual ao simulador do dash): pecas da MESMA largura que cabem lado a lado
  // no rolo dividem o corte — o tecido e cobrado uma vez por fileira, nao uma vez por peca
  const pecasPorFileira = Math.max(1, Math.floor((largUsadaTec + 1e-9) / L));
  const fileiras = Math.ceil(QTD / pecasPorFileira);
  const custoTecTotal = custoTecUnit * fileiras;
  if (fileiras < QTD) linhas.push(`- APROVEITAMENTO DE TECIDO: ${pecasPorFileira} pecas de ${f2(L)} cabem lado a lado no rolo de ${f2(largUsadaTec)} -> ${fileiras} corte(s) de tecido em vez de ${QTD}. Ja considerado nos totais.`);
  linhas.push(`- AREA JA CALCULADA: altura_usada=${alturaUsada.toFixed(4)}, area_m2=${areaM2.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_tecido_unitario=${custoTecUnit.toFixed(4)}`);
  linhas.push(`    custo_rolo_base_total=${(custoTecTotal).toFixed(4)}`);
  linhas.push(`    custo_motorizacao_total=${(custoEstruturaUnit * QTD + custoControleTotal).toFixed(4)}`);
  linhas.push(`    custo_acabamento_total=${(custoAcabUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2=${((custoTecTotal / QTD + custoEstruturaUnit) / (L * A)).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
// fatores de parceiro POR ITEM, iguais aos do dash (24/08). So motor (1,45) e bando
// (1,20) diferem do padrao 1,4 — tecido, ferragens, barra e kitbox ja eram 1,4.
const _par = (chave, padrao) => {
  const p = all('supa_parametros').find(x => x.chave === chave);
  return p && Number(p.valor) > 0 ? Number(p.valor) : padrao;
};
const _fator = _par('custo_parceiro', 1.4);
const _fatorMotor = _par('parceiro_motor', _fator);
const _acabN = norm(ped.Acabamentos || '');
const _fatorAcab = (_acabN.includes('BANDO'))
  ? _par(_acabN.includes('PRET') ? 'parceiro_bando_preto' : 'parceiro_bando_branco', _fator)
  : _acabN.includes('BARRA') ? _par('parceiro_barra', _fator)
  : (_acabN.includes('KIT') || _acabN.includes('BOX')) ? _par('parceiro_kitbox', _fator)
  : _fator;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco, custo_parceiro: _fator,
  custo_parceiro_motor: _fatorMotor, custo_parceiro_acabamento: _fatorAcab }) }];

  },
  "sub-calc-double::Code_Calculadora_Double": async function ($, $input, $getWorkflowStaticData, Date, console) {
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

const qtd = Number(jsonData.quantidade) || 1;
const largOrig = Number(jsonData.largura_original) || 0;
const altOrig = Number(jsonData.altura_original) || 0;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo.";

// CINTO DE SEGURANÇA
const areaM2 = Number(jsonData.custos?.tecido_detalhes?.area_m2) || 0;
const precoM2Planilha = Number(jsonData.custos?.tecido_detalhes?.preco_m2_planilha) || 0;
let custoTecidoUnit = Number(jsonData.custos?.tecido_detalhes?.custo_tecido_unitario_calculado) || 0;

if (custoTecidoUnit === precoM2Planilha && areaM2 > 1) {
    custoTecidoUnit = areaM2 * precoM2Planilha;
}

const ferragemUnit = Number(jsonData.custos?.ferragem_unitario) || Number(jsonData.custos?.ferragem_matriz_detalhes?.custo_ferragem_unitario) || 0;
const acabamentoUnit = Number(jsonData.custos?.acabamento_unitario) || 0;
const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// Custos Totais
const custoDoubleTotal = (custoTecidoUnit + ferragemUnit) * qtd;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoDoubleTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}
const custoAcabamentoTotal = acabamentoUnit * qtd;

// Custo M2 da Double (Sempre sobre a área da janela original, não do tecido gasto)
const areaOriginalJanela = largOrig * altOrig;
const custoM2 = areaOriginalJanela > 0 ? ((custoTecidoUnit + ferragemUnit) / areaOriginalJanela) : 0;

// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// Matemática de VENDA
let vendaDouble4x = 0;
let vendaAcabamento4x = 0;
let vendaTotalCliente = 0; // Exclusivo da Double (Soma persiana + acabamento pro cliente)

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

if (whatsBool) {
  vendaDouble4x = arredondarVenda(custoDoubleTotal * 2.8 * 1.06 * 1.06);
  vendaAcabamento4x = arredondarVenda(custoAcabamentoTotal * 2.2 * 1.06 * 1.06);
  vendaTotalCliente = vendaDouble4x + vendaAcabamento4x; 
}

function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    
    custos: {
      double_total: formatarBRL(custoDoubleTotal),
      acabamento_total: formatarBRL(custoAcabamentoTotal),
      custo_por_m2: formatarBRL(custoM2),
      instalacao: formatarBRL(instalacaoTotal)
    },
    
    vendas: {
      double_4x_puro: formatarBRL(vendaDouble4x),
      acabamento_4x_puro: formatarBRL(vendaAcabamento4x),
      venda_total_cliente: formatarBRL(vendaTotalCliente), // A soma que vai pro WhatsApp
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-double::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-double::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-double::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// custo real da loja (producao terceirizada) = tabela x custo_parceiro; venda NAO muda
let FATOR_PARCEIRO = 1.4;
try { const _p = $('code_dados | resolver_precos').first().json.custo_parceiro;
      if (Number(_p) > 0) FATOR_PARCEIRO = Number(_p); } catch (e) {}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal * FATOR_PARCEIRO,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-double::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'Double', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  out = {
    responsavel: d.Responsavel, cliente: d.Cliente, whats: String(d.Whats),
    erro: false, quantidade: qtd,
    largura_original: Number(d.Larg), altura_original: Number(d.Alt),
    nomenclatura_comercial: `Double ${cls}`,
    resumo_execucao: `Persiana Double ${cls}, Tecido ${tec}, Medidas: ${Number(d.Larg).toFixed(2)}m x ${Number(d.Alt).toFixed(2)}m, Acabamento: ${d.Acabamentos || 'Sem'}.`,
    custos: {
      tecido_detalhes: {
        largura_usada: r4(kv.largura_usada), altura_dupla_usada: r4(kv.altura_usada),
        area_m2: r4(kv.area_m2), preco_m2_planilha: r4(kv.preco_m2),
        custo_tecido_unitario_calculado: r4(kv.custo_tecido_unitario),
      },
      ferragem_unitario: r4(kv.custo_ferragem_unitario),
      acabamento_unitario: r4(kv.custo_acabamento_unitario),
      soma_persiana_sem_acabamento: r4((kv.custo_tecido_unitario ?? 0) + (kv.custo_ferragem_unitario ?? 0)),
      resumo_custos: {
        custo_double_total: r4(kv.custo_double_total), custo_por_m2: r4(kv.custo_por_m2),
        custo_acabamento_total: r4(kv.custo_acabamento_total), instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-double::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

let tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(ped.Tecido));
let semLargura = null;
let tecidoResolvido = '';
if (!tecs.length) {
  // v2 (18/08): FAMILIA/PREFIXO antes do tipo — "SCREEN 1%" / "BK LINHO" / "SCREEN 3% BEGE " → tecidos cujo nome
  // COMECA com o pedido (qualquer cor/variante); escolhe o mais em conta da familia para a largura.
  // Antes "SCREEN 1%" caia no tipo TELA_SOLAR e virava SCREEN 3% (mais barato do tipo) — preco errado.
  const alvoFam = norm(ped.Tecido);
  const familiaTodas = alvoFam.length >= 3 ? all('supa_tecidos').filter(t => norm(t.nome).startsWith(alvoFam)) : [];
  const familia = familiaTodas.filter(t => Number(t.largura) >= L - 1e-9);
  if (!familia.length && familiaTodas.length) semLargura = familiaTodas;   // existe, mas nao nessa largura
  if (familia.length) {
    const melhorPorNome = {};
    for (const t of familia) {
      const k = norm(t.nome);
      if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
    }
    const ranked = Object.values(melhorPorNome).sort((a, b) =>
      (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)) || norm(a.nome).localeCompare(norm(b.nome)));
    const escolhido = ranked[0];
    tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
    tecidoResolvido = escolhido.nome;
  }
}
if (!tecs.length) {
  // o cliente costuma falar o TIPO ("blackout", "bk", "tela solar", "voil") e nao o nome do tecido.
  const alvo = norm(ped.Tecido);
  const tipoAlvo = /BLACKOUT|BLECAUTE|BK/.test(alvo) ? 'BLACKOUT'
                 : /TELA|SCREEN|SOLAR/.test(alvo) ? 'TELA_SOLAR'
                 : /DECORATIV|TRANSLUC|TRANSLÚC|VOIL|VOAL/.test(alvo) ? 'DECORATIVO' : '';
  if (tipoAlvo) {
    const doTipoTodas = all('supa_tecidos').filter(t => norm(t.tipo).startsWith(tipoAlvo));  // tela_solar_1/_3 (T2, 19/08)
    const doTipo = doTipoTodas.filter(t => Number(t.largura) >= L - 1e-9);
    if (!doTipo.length && doTipoTodas.length && !semLargura) semLargura = doTipoTodas;
    if (doTipo.length) {
      // mais barato do tipo para esta largura (mesmo criterio do modo economico)
      const melhorPorNome = {};
      for (const t of doTipo) {
        const k = norm(t.nome);
        if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
      }
      const ranked = Object.values(melhorPorNome).sort((a, b) =>
        (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)));
      const escolhido = ranked[0];
      tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
      tecidoResolvido = escolhido.nome;
    }
  }
}
if (!tecs.length && semLargura) {
  // 18/08: o tecido EXISTE, so nao ha rolo com essa largura — devolver o motivo real (a Stella oferece dividir em pecas)
  const lgsF = [...new Set(semLargura.map(t => Number(t.largura)))].sort((a, b) => a - b);
  const maxF = lgsF[lgsF.length - 1];
  const pecas = Math.max(2, Math.ceil(L / maxF));
  indisponivel = `LARGURA: o tecido "${ped.Tecido}" existe, mas nao ha rolo com largura >= ${f2(L)} (larguras: ${lgsF.map(f2).join(' / ')}; maxima ${f2(maxF)}). Nessa largura a persiana precisa ser feita em ${pecas} pecas — sugira ao cliente cotar ${pecas} pecas de ${f2(L / pecas)} de largura cada (mesma altura).`;
} else if (!tecs.length) {
  indisponivel = `Tecido "${ped.Tecido}" nao encontrado no banco de precos.`;
} else {
  const lg = up(tecs.map(t => t.largura), L);
  if (lg == null) {
    indisponivel = `Tecido "${ped.Tecido}": nenhuma largura disponivel >= ${f2(L)}.`;
  } else {
    const t = tecs.find(x => Math.abs(Number(x.largura) - lg) < 1e-9);
    largUsadaTec = lg; precoM2Tec = Number(t.preco);
    if (tecidoResolvido) linhas.push(`- ATENCAO: o cliente pediu "${ped.Tecido}" (tipo generico). Tecido escolhido: "${tecidoResolvido}" (a opcao mais em conta desse tipo para a medida). Use ESSE nome no orcamento e diga ao cliente qual tecido foi considerado.`);
    linhas.push(`- TECIDO "${tecidoResolvido || ped.Tecido}": largura_usada=${f2(lg)} (menor disponivel >= ${f2(L)}), preco_m2=${f2(t.preco)}`);
    if (t.em_promocao === true || String(t.em_promocao) === 'true') {
      const fim = t.promo_fim ? String(t.promo_fim).slice(0, 10).split('-').reverse().join('/') : '';
      linhas.push(`- PROMOCAO ATIVA no tecido \"${ped.Tecido}\"${fim ? ' valida ate ' + fim : ''}: de R$ ${f2(t.preco_cheio).replace('.', ',')} por R$ ${f2(t.preco).replace('.', ',')} (${Number(t.desconto_pct) || 0}% OFF — uso interno, NAO repassar numeros ao cliente). O calculo ja usa o preco promocional ${f2(t.preco)}. COPIE esta linha inteira no resumo_execucao.`);
    }
  }
}

if (!indisponivel) {
  const cor = norm(ped['Cor Ferragem']).includes('PRET') ? 'PRETA' : 'BRANCA';
  const fam = all('supa_ferragem_familias').find(f => f.familia === 'DOUBLE' && f.cor === cor);
  if (!fam) {
    indisponivel = `Familia FERRAGEM DOUBLE ${cor} nao encontrada.`;
  } else {
    const escada = all('supa_ferragem_escada').filter(e => e.familia === 'DOUBLE' && e.cor === cor);
    let custoF = null, lgF = null;
    if (escada.length > 0) {
      lgF = up(escada.map(e => e.largura), L);
      if (lgF != null) custoF = Number(escada.find(e => Math.abs(Number(e.largura) - lgF) < 1e-9).custo);
    } else {
      const comps = all('supa_ferragem_componentes').filter(c => c.familia === 'DOUBLE' && c.cor === cor);
      const ml = comps.filter(c => c.tipo_custo === 'por_metro').reduce((s, c) => s + Number(c.valor), 0);
      const fixo = comps.filter(c => c.tipo_custo === 'fixo').reduce((s, c) => s + Number(c.valor), 0);
      const grade = [];
      for (let x = Number(fam.larg_min); x <= Number(fam.larg_max) + 1e-9; x += Number(fam.passo)) grade.push(Math.round(x * 100) / 100);
      lgF = up(grade, L);
      if (lgF != null) custoF = Math.round((ml * lgF + fixo + 1e-9) * 100) / 100;
    }
    if (custoF == null) indisponivel = `FERRAGEM DOUBLE ${cor}: largura ${f2(L)} acima do maximo.`;
    else { custoEstruturaUnit = Number(custoF); linhas.push(`- FERRAGEM DOUBLE ${cor}, linha largura=${f2(lgF)}: custo_ferragem_unitario=${f2(custoF)}`); }
  }
}

const acab = norm(ped.Acabamentos);
if (!indisponivel) {
  if (!acab || acab === 'SEM' || acab === 'NENHUM') {
    linhas.push('- ACABAMENTO: nenhum. custo_acabamento_unitario = 0.');
  } else if (acab.includes('KIT') || acab.includes('BOX')) {
    linhas.push('- ACABAMENTO Kit Box: se o prompt tiver formula de Kit Box, calcule-a com a Calculator; senao custo_acabamento_unitario = 0.');
  } else if (acab.includes('BANDO') || acab.includes('BANDÔ')) {
    const corB = acab.includes('PRET') ? 'PRETO' : 'BRANCO';
    const p = all('supa_bandos_params').find(x => x.cor === corB) || { preco_metro: 0, par: 0, cd1: 0, cd2: 0 };
    const bs = all('supa_bandos').filter(b => b.cor === corB && Number(b.largura) > 0);
    const lgB = up(bs.map(b => b.largura), L);
    if (lgB == null) {
      indisponivel = `Bando ${corB}: nenhuma largura >= ${f2(L)}.`;
    } else {
      const b = bs.find(x => Math.abs(Number(x.largura) - lgB) < 1e-9);
      const preco = Number(b.largura) * Number(p.preco_metro) + Number(b.qtd_cd ?? 0) * (Number(p.cd1) + Number(p.cd2)) + Number(p.par);
      custoAcabUnit = preco;
      linhas.push(`- ACABAMENTO BANDO ${corB} (largura ${f2(lgB)}): custo_acabamento_unitario=${f2(preco)}`);
    }
  } else if (acab.includes('BARRA') || acab.includes('NIVELADORA')) {
    const params = all('supa_parametros');
    const pv = (chave, padrao) => { const p = params.find(x => x.chave === chave); return p ? Number(p.valor) : padrao; };
    const faixas = all('supa_barra_faixas').sort((a, b) => Number(a.largura_min) - Number(b.largura_min));
    const metro = pv('barra_preco_metro', 14.4), presilha = pv('barra_preco_presilha', 0.45);
    const grade = [];
    for (let x = 1.0; x <= 6.0 + 1e-9; x += 0.1) grade.push(Math.round(x * 100) / 100);
    const lgN = up(grade, L);
    let q = faixas[0] ? Number(faixas[0].qtd_presilhas) : 2;
    for (const fx of faixas) if (lgN >= Number(fx.largura_min)) q = Number(fx.qtd_presilhas);
    linhas.push(`- ACABAMENTO BARRA NIVELADORA (largura ${f2(lgN)}): custo_acabamento_unitario=${f2(metro * lgN + presilha * q)}`);
  } else {
    linhas.push(`- ACABAMENTO "${ped.Acabamentos}": nao reconhecido. custo_acabamento_unitario = 0 e registre no resumo_execucao.`);
  }
}


// ---- TOTAIS JA CALCULADOS (deterministico; o agente NAO pode recalcular) ----
if (!indisponivel) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const alturaUsada = A * 2 + 0.50;
  const areaM2 = largUsadaTec * alturaUsada;
  const custoTecUnit = areaM2 * precoM2Tec;
  // aproveitamento (igual ao simulador do dash): pecas da MESMA largura que cabem lado a lado
  // no rolo dividem o corte — o tecido e cobrado uma vez por fileira, nao uma vez por peca
  const pecasPorFileira = Math.max(1, Math.floor((largUsadaTec + 1e-9) / L));
  const fileiras = Math.ceil(QTD / pecasPorFileira);
  const custoTecTotal = custoTecUnit * fileiras;
  if (fileiras < QTD) linhas.push(`- APROVEITAMENTO DE TECIDO: ${pecasPorFileira} pecas de ${f2(L)} cabem lado a lado no rolo de ${f2(largUsadaTec)} -> ${fileiras} corte(s) de tecido em vez de ${QTD}. Ja considerado nos totais.`);
  const baseUnit = custoTecUnit + custoEstruturaUnit;
  linhas.push(`- AREA JA CALCULADA: altura_usada=${alturaUsada.toFixed(4)}, area_m2=${areaM2.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_tecido_unitario=${custoTecUnit.toFixed(4)}`);
  linhas.push(`    custo_double_total=${(custoTecTotal + custoEstruturaUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_acabamento_total=${(custoAcabUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2=${((custoTecTotal / QTD + custoEstruturaUnit) / (L * A)).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
const _pp = all('supa_parametros').find(p => p.chave === 'custo_parceiro');
const _fator = _pp && Number(_pp.valor) > 0 ? Number(_pp.valor) : 1.4;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco, custo_parceiro: _fator }) }];

  },
  "sub-calc-romana::Code_Calculadora_Romana": async function ($, $input, $getWorkflowStaticData, Date, console) {
// 1. Pega os dados do Agente 1 (Investigador de Custos Romana)
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

// 2. Extrai Variáveis Básicas
const qtd = Number(jsonData.quantidade) || 1;
const largOrig = Number(jsonData.largura_original) || 0;
const altOrig = Number(jsonData.altura_original) || 0;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo gerado.";

// CINTO DE SEGURANÇA: Conferência da matemática da IA
const areaM2 = Number(jsonData.custos?.tecido_detalhes?.area_m2) || 0;
const precoM2Planilha = Number(jsonData.custos?.tecido_detalhes?.preco_m2_planilha) || 0;
let custoTecidoUnit = Number(jsonData.custos?.tecido_detalhes?.custo_tecido_unitario_calculado) || 0;

// Corrige se a IA esquecer de multiplicar área * preço
if (custoTecidoUnit === precoM2Planilha && areaM2 > 1) {
    custoTecidoUnit = areaM2 * precoM2Planilha;
}

const ferragemUnit = Number(jsonData.custos?.ferragem_matriz_detalhes?.custo_ferragem_unitario) || Number(jsonData.custos?.ferragem_unitario) || 0;
const acabamentoUnit = Number(jsonData.custos?.acabamento_unitario) || 0;
const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// Recalculando totais para garantia de 100%
const custoRomanaTotal = (custoTecidoUnit + ferragemUnit) * qtd;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoRomanaTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}
const custoAcabamentoTotal = acabamentoUnit * qtd;

// Recalculando custo do M2 correto
const areaOriginal = largOrig * altOrig;
const custoM2 = areaOriginal > 0 ? ((custoTecidoUnit + ferragemUnit) / areaOriginal) : 0;

// Determina se vai pro WhatsApp
// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// 3. Matemática de VENDA (Somente se whats == true)
let vendaRomana4x = 0;
let vendaAcabamento4x = 0;

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

if (whatsBool) {
  // Fórmulas da Romana: Custo * 2.8 * 1.06 * 1.06
  vendaRomana4x = arredondarVenda(custoRomanaTotal * 2.8 * 1.06 * 1.06);
  vendaAcabamento4x = arredondarVenda(custoAcabamentoTotal * 2.2 * 1.06 * 1.06);
}

// 4. Formatação de Moeda BRL
function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 5. Saída Final do Code Node
return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    
    // Custos (Para BD)
    custos: {
      romana_total: formatarBRL(custoRomanaTotal),
      acabamento_total: formatarBRL(custoAcabamentoTotal),
      custo_por_m2: formatarBRL(custoM2),
      instalacao: formatarBRL(instalacaoTotal)
    },
    
    // Vendas (Para Stella)
    vendas: {
      romana_4x: formatarBRL(vendaRomana4x),
      acabamento_4x: formatarBRL(vendaAcabamento4x),
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-romana::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-romana::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-romana::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// custo real da loja (producao terceirizada) = tabela x custo_parceiro; venda NAO muda
let FATOR_PARCEIRO = 1.4;
try { const _p = $('code_dados | resolver_precos').first().json.custo_parceiro;
      if (Number(_p) > 0) FATOR_PARCEIRO = Number(_p); } catch (e) {}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal * FATOR_PARCEIRO,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-romana::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'Romana', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  out = {
    responsavel: d.Responsavel, linha: 'Romana', cliente: d.Cliente, whats: String(d.Whats),
    erro: false, quantidade: qtd,
    largura_original: Number(d.Larg), altura_original: Number(d.Alt),
    nomenclatura_comercial: `Romana ${cls}`,
    resumo_execucao: `Persiana Romana ${cls}, Tecido ${tec}, ${Number(d.Larg).toFixed(2)}m x ${Number(d.Alt).toFixed(2)}m, ferragem pela matriz ${r4(kv.linha_largura).toFixed(2)} x ${r4(kv.coluna_altura).toFixed(2)}.`,
    custos: {
      tecido_detalhes: {
        largura_usada: r4(kv.largura_usada), altura_usada: r4(kv.altura_usada),
        area_m2: r4(kv.area_m2), preco_m2_planilha: r4(kv.preco_m2),
        custo_tecido_unitario_calculado: r4(kv.custo_tecido_unitario),
      },
      ferragem_matriz_detalhes: {
        linha_largura_usada: r4(kv.linha_largura), coluna_altura_usada: r4(kv.coluna_altura),
        custo_ferragem_unitario: r4(kv.custo_ferragem_unitario),
      },
      acabamento_unitario: r4(kv.custo_acabamento_unitario),
      soma_persiana_sem_acabamento: r4((kv.custo_tecido_unitario ?? 0) + (kv.custo_ferragem_unitario ?? 0)),
      resumo_custos: {
        custo_romana_total: r4(kv.custo_romana_total), custo_por_m2: r4(kv.custo_por_m2),
        custo_acabamento_total: r4(kv.custo_acabamento_total), instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-romana::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

let tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(ped.Tecido));
let semLargura = null;
let tecidoResolvido = '';
if (!tecs.length) {
  // v2 (18/08): FAMILIA/PREFIXO antes do tipo — "SCREEN 1%" / "BK LINHO" / "SCREEN 3% BEGE " → tecidos cujo nome
  // COMECA com o pedido (qualquer cor/variante); escolhe o mais em conta da familia para a largura.
  // Antes "SCREEN 1%" caia no tipo TELA_SOLAR e virava SCREEN 3% (mais barato do tipo) — preco errado.
  const alvoFam = norm(ped.Tecido);
  const familiaTodas = alvoFam.length >= 3 ? all('supa_tecidos').filter(t => norm(t.nome).startsWith(alvoFam)) : [];
  const familia = familiaTodas.filter(t => Number(t.largura) >= L - 1e-9);
  if (!familia.length && familiaTodas.length) semLargura = familiaTodas;   // existe, mas nao nessa largura
  if (familia.length) {
    const melhorPorNome = {};
    for (const t of familia) {
      const k = norm(t.nome);
      if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
    }
    const ranked = Object.values(melhorPorNome).sort((a, b) =>
      (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)) || norm(a.nome).localeCompare(norm(b.nome)));
    const escolhido = ranked[0];
    tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
    tecidoResolvido = escolhido.nome;
  }
}
if (!tecs.length) {
  // o cliente costuma falar o TIPO ("blackout", "bk", "tela solar", "voil") e nao o nome do tecido.
  const alvo = norm(ped.Tecido);
  const tipoAlvo = /BLACKOUT|BLECAUTE|BK/.test(alvo) ? 'BLACKOUT'
                 : /TELA|SCREEN|SOLAR/.test(alvo) ? 'TELA_SOLAR'
                 : /DECORATIV|TRANSLUC|TRANSLÚC|VOIL|VOAL/.test(alvo) ? 'DECORATIVO' : '';
  if (tipoAlvo) {
    const doTipoTodas = all('supa_tecidos').filter(t => norm(t.tipo).startsWith(tipoAlvo));  // tela_solar_1/_3 (T2, 19/08)
    const doTipo = doTipoTodas.filter(t => Number(t.largura) >= L - 1e-9);
    if (!doTipo.length && doTipoTodas.length && !semLargura) semLargura = doTipoTodas;
    if (doTipo.length) {
      // mais barato do tipo para esta largura (mesmo criterio do modo economico)
      const melhorPorNome = {};
      for (const t of doTipo) {
        const k = norm(t.nome);
        if (!melhorPorNome[k] || Number(t.largura) < Number(melhorPorNome[k].largura)) melhorPorNome[k] = t;
      }
      const ranked = Object.values(melhorPorNome).sort((a, b) =>
        (Number(a.preco) * Number(a.largura)) - (Number(b.preco) * Number(b.largura)));
      const escolhido = ranked[0];
      tecs = all('supa_tecidos').filter(t => norm(t.nome) === norm(escolhido.nome));
      tecidoResolvido = escolhido.nome;
    }
  }
}
if (!tecs.length && semLargura) {
  // 18/08: o tecido EXISTE, so nao ha rolo com essa largura — devolver o motivo real (a Stella oferece dividir em pecas)
  const lgsF = [...new Set(semLargura.map(t => Number(t.largura)))].sort((a, b) => a - b);
  const maxF = lgsF[lgsF.length - 1];
  const pecas = Math.max(2, Math.ceil(L / maxF));
  indisponivel = `LARGURA: o tecido "${ped.Tecido}" existe, mas nao ha rolo com largura >= ${f2(L)} (larguras: ${lgsF.map(f2).join(' / ')}; maxima ${f2(maxF)}). Nessa largura a persiana precisa ser feita em ${pecas} pecas — sugira ao cliente cotar ${pecas} pecas de ${f2(L / pecas)} de largura cada (mesma altura).`;
} else if (!tecs.length) {
  indisponivel = `Tecido "${ped.Tecido}" nao encontrado no banco de precos.`;
} else {
  const lg = up(tecs.map(t => t.largura), L);
  if (lg == null) {
    indisponivel = `Tecido "${ped.Tecido}": nenhuma largura disponivel >= ${f2(L)}.`;
  } else {
    const t = tecs.find(x => Math.abs(Number(x.largura) - lg) < 1e-9);
    largUsadaTec = lg; precoM2Tec = Number(t.preco);
    if (tecidoResolvido) linhas.push(`- ATENCAO: o cliente pediu "${ped.Tecido}" (tipo generico). Tecido escolhido: "${tecidoResolvido}" (a opcao mais em conta desse tipo para a medida). Use ESSE nome no orcamento e diga ao cliente qual tecido foi considerado.`);
    linhas.push(`- TECIDO "${tecidoResolvido || ped.Tecido}": largura_usada=${f2(lg)} (menor disponivel >= ${f2(L)}), preco_m2=${f2(t.preco)}`);
    if (t.em_promocao === true || String(t.em_promocao) === 'true') {
      const fim = t.promo_fim ? String(t.promo_fim).slice(0, 10).split('-').reverse().join('/') : '';
      linhas.push(`- PROMOCAO ATIVA no tecido \"${ped.Tecido}\"${fim ? ' valida ate ' + fim : ''}: de R$ ${f2(t.preco_cheio).replace('.', ',')} por R$ ${f2(t.preco).replace('.', ',')} (${Number(t.desconto_pct) || 0}% OFF — uso interno, NAO repassar numeros ao cliente). O calculo ja usa o preco promocional ${f2(t.preco)}. COPIE esta linha inteira no resumo_execucao.`);
    }
  }
}

if (!indisponivel) {
  const mz = all('supa_romana_matriz');
  const lgM = up(mz.map(r => r.largura), L);
  const alts = lgM == null ? [] : mz.filter(r => Math.abs(Number(r.largura) - lgM) < 1e-9).map(r => r.altura);
  const altM = up(alts, A);
  if (lgM == null || altM == null) {
    indisponivel = `Matriz Romana: sem cruzamento para ${f2(L)} x ${f2(A)}.`;
  } else {
    const cel = mz.find(r => Math.abs(Number(r.largura) - lgM) < 1e-9 && Math.abs(Number(r.altura) - altM) < 1e-9);
    custoEstruturaUnit = Number(cel.custo);
    linhas.push(`- FERRAGEM ROMANA (matriz): linha_largura=${f2(lgM)}, coluna_altura=${f2(altM)}, custo_ferragem_unitario=${f2(cel.custo)}`);
  }
}

const acab = norm(ped.Acabamentos);
if (!indisponivel) {
  if (!acab || acab === 'SEM' || acab === 'NENHUM') {
    linhas.push('- ACABAMENTO: nenhum. custo_acabamento_unitario = 0.');
  } else if (acab.includes('KIT') || acab.includes('BOX')) {
    linhas.push('- ACABAMENTO Kit Box: se o prompt tiver formula de Kit Box, calcule-a com a Calculator; senao custo_acabamento_unitario = 0.');
  } else if (acab.includes('BANDO') || acab.includes('BANDÔ')) {
    const corB = acab.includes('PRET') ? 'PRETO' : 'BRANCO';
    const p = all('supa_bandos_params').find(x => x.cor === corB) || { preco_metro: 0, par: 0, cd1: 0, cd2: 0 };
    const bs = all('supa_bandos').filter(b => b.cor === corB && Number(b.largura) > 0);
    const lgB = up(bs.map(b => b.largura), L);
    if (lgB == null) {
      indisponivel = `Bando ${corB}: nenhuma largura >= ${f2(L)}.`;
    } else {
      const b = bs.find(x => Math.abs(Number(x.largura) - lgB) < 1e-9);
      const preco = Number(b.largura) * Number(p.preco_metro) + Number(b.qtd_cd ?? 0) * (Number(p.cd1) + Number(p.cd2)) + Number(p.par);
      custoAcabUnit = preco;
      linhas.push(`- ACABAMENTO BANDO ${corB} (largura ${f2(lgB)}): custo_acabamento_unitario=${f2(preco)}`);
    }
  } else if (acab.includes('BARRA') || acab.includes('NIVELADORA')) {
    const params = all('supa_parametros');
    const pv = (chave, padrao) => { const p = params.find(x => x.chave === chave); return p ? Number(p.valor) : padrao; };
    const faixas = all('supa_barra_faixas').sort((a, b) => Number(a.largura_min) - Number(b.largura_min));
    const metro = pv('barra_preco_metro', 14.4), presilha = pv('barra_preco_presilha', 0.45);
    const grade = [];
    for (let x = 1.0; x <= 6.0 + 1e-9; x += 0.1) grade.push(Math.round(x * 100) / 100);
    const lgN = up(grade, L);
    let q = faixas[0] ? Number(faixas[0].qtd_presilhas) : 2;
    for (const fx of faixas) if (lgN >= Number(fx.largura_min)) q = Number(fx.qtd_presilhas);
    linhas.push(`- ACABAMENTO BARRA NIVELADORA (largura ${f2(lgN)}): custo_acabamento_unitario=${f2(metro * lgN + presilha * q)}`);
  } else {
    linhas.push(`- ACABAMENTO "${ped.Acabamentos}": nao reconhecido. custo_acabamento_unitario = 0 e registre no resumo_execucao.`);
  }
}


// ---- TOTAIS JA CALCULADOS (deterministico; o agente NAO pode recalcular) ----
if (!indisponivel) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const alturaUsada = A + 0.20;
  const areaM2 = largUsadaTec * alturaUsada;
  const custoTecUnit = areaM2 * precoM2Tec;
  // aproveitamento (igual ao simulador do dash): pecas da MESMA largura que cabem lado a lado
  // no rolo dividem o corte — o tecido e cobrado uma vez por fileira, nao uma vez por peca
  const pecasPorFileira = Math.max(1, Math.floor((largUsadaTec + 1e-9) / L));
  const fileiras = Math.ceil(QTD / pecasPorFileira);
  const custoTecTotal = custoTecUnit * fileiras;
  if (fileiras < QTD) linhas.push(`- APROVEITAMENTO DE TECIDO: ${pecasPorFileira} pecas de ${f2(L)} cabem lado a lado no rolo de ${f2(largUsadaTec)} -> ${fileiras} corte(s) de tecido em vez de ${QTD}. Ja considerado nos totais.`);
  const baseUnit = custoTecUnit + custoEstruturaUnit;
  linhas.push(`- AREA JA CALCULADA: altura_usada=${alturaUsada.toFixed(4)}, area_m2=${areaM2.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_tecido_unitario=${custoTecUnit.toFixed(4)}`);
  linhas.push(`    custo_romana_total=${(custoTecTotal + custoEstruturaUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_acabamento_total=${(custoAcabUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2=${((custoTecTotal / QTD + custoEstruturaUnit) / (L * A)).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
const _pp = all('supa_parametros').find(p => p.chave === 'custo_parceiro');
const _fator = _pp && Number(_pp.valor) > 0 ? Number(_pp.valor) : 1.4;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco, custo_parceiro: _fator }) }];

  },
  "sub-calc-ph-aluminio::Code_Calculadora_PH_25": async function ($, $input, $getWorkflowStaticData, Date, console) {
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

const qtd = Number(jsonData.quantidade) || 1;
const largOrig = Number(jsonData.largura_original) || 0;
const altOrig = Number(jsonData.altura_original) || 0;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo.";

// CINTO DE SEGURANÇA PARA A PH DE ALUMÍNIO
const areaCobrada = Number(jsonData.custos?.material_detalhes?.area_cobrada) || 0;
const areaReal = Number(jsonData.custos?.material_detalhes?.area_real) || (largOrig * altOrig);
const precoM2Planilha = Number(jsonData.custos?.material_detalhes?.preco_m2_planilha) || 0;
let custoMaterialUnit = Number(jsonData.custos?.material_detalhes?.custo_material_unitario_calculado) || 0;

// Corrige a IA se ela não multiplicou pela área cobrada corretamente
if (custoMaterialUnit === precoM2Planilha && areaCobrada >= 1.20) {
    custoMaterialUnit = areaCobrada * precoM2Planilha;
}

const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// Custos Totais
const custoPhTotal = custoMaterialUnit * qtd;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoPhTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}

// Custo M2 (Indicador baseado na área real, conforme regra)
const custoM2Real = areaReal > 0 ? (custoMaterialUnit / areaReal) : 0;

// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// Matemática de VENDA - MARGEM ESPECÍFICA DA PH (1.8)
let vendaPh4x = 0;

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

if (whatsBool) {
  // ATENÇÃO AQUI: Multiplicador 1.8 para a PH!
  vendaPh4x = arredondarVenda(custoPhTotal * 1.8 * 1.06 * 1.06);
}

function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial, // O artigo/modelo
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    
    custos: {
      ph_total: formatarBRL(custoPhTotal),
      acabamento_total: "R$ 0,00", // PH não tem acabamento separado
      custo_por_m2: formatarBRL(custoM2Real),
      instalacao: formatarBRL(instalacaoTotal)
    },
    
    vendas: {
      ph_4x: formatarBRL(vendaPh4x),
      acabamento_4x: "R$ 0,00",
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-ph-aluminio::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-ph-aluminio::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-ph-aluminio::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-ph-aluminio::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'PERSIANA HORIZONTAL DE ALUMINIO 25MM', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  out = {
    responsavel: d.Responsavel, linha: 'PERSIANA HORIZONTAL DE ALUMINIO 25MM',
    cliente: d.Cliente, whats: String(d.Whats), erro: false, quantidade: qtd,
    largura_original: Number(d.Larg), altura_original: Number(d.Alt),
    nomenclatura_comercial: String(d.Tecido || ''),
    resumo_execucao: `${Number(d.Larg)}m x ${Number(d.Alt)}m (Qtde: ${qtd})`,
    custos: {
      material_detalhes: {
        area_real: r4(kv.area_real), area_cobrada: r4(kv.area_cobrada),
        preco_m2_planilha: r4(kv.preco_m2),
        custo_material_unitario_calculado: r4(kv.custo_material_unitario),
      },
      soma_unidade_total: r4(kv.custo_material_unitario),
      resumo_custos: {
        custo_ph_total: r4(kv.custo_ph_total), custo_por_m2_real: r4(kv.custo_por_m2_real),
        instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-ph-aluminio::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

const CAT = 'PH_ALUMINIO';
const arts = all('supa_artigos').filter(a => a.categoria === CAT);
const art = arts.find(a => norm(a.nome) === norm(ped.Tecido));
if (!art) {
  indisponivel = `Artigo "${ped.Tecido}" nao encontrado na categoria ${CAT}. Disponiveis: ${arts.map(a => a.nome).join(' | ')}`;
} else {
  linhas.push(`- ARTIGO "${art.nome}": preco_m2=${f2(art.preco)}`);
}


// ---- TOTAIS JA CALCULADOS (trava de 1,20 m2 aplicada aqui) ----
if (!indisponivel && art) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const areaReal = L * A;
  const areaCobrada = areaReal < 1.20 ? 1.20 : areaReal;
  const custoUnit = areaCobrada * Number(art.preco);
  linhas.push(`- AREA JA CALCULADA: area_real=${areaReal.toFixed(4)}, area_cobrada=${areaCobrada.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_material_unitario=${custoUnit.toFixed(4)}`);
  linhas.push(`    custo_ph_total=${(custoUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2_real=${(custoUnit / areaReal).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco }) }];

  },
  "sub-calc-pv::Code_Calculadora_PV": async function ($, $input, $getWorkflowStaticData, Date, console) {
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

const qtd = Number(jsonData.quantidade) || 1;
const largOrig = Number(jsonData.largura_original) || 0;
const altOrig = Number(jsonData.altura_original) || 0;
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo.";

// CINTO DE SEGURANÇA PARA A DUPLA TRAVA DA PV
const alturaTecnica = altOrig < 1.50 ? 1.50 : altOrig;
const areaProvisoria = largOrig * alturaTecnica;
const areaCobrada = areaProvisoria < 1.50 ? 1.50 : areaProvisoria;
const areaReal = largOrig * altOrig;

const precoM2Planilha = Number(jsonData.custos?.material_detalhes?.preco_m2_planilha) || 0;
let custoMaterialUnit = Number(jsonData.custos?.material_detalhes?.custo_material_unitario_calculado) || 0;

// Corrige a IA caso ela falhe na multiplicação da área cobrada
if (custoMaterialUnit === precoM2Planilha && areaCobrada >= 1.50) {
    custoMaterialUnit = areaCobrada * precoM2Planilha;
} else if (custoMaterialUnit === 0) {
    custoMaterialUnit = areaCobrada * precoM2Planilha;
}

const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// Custos Totais
const custoPvTotal = custoMaterialUnit * qtd;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoPvTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}

// Custo M2 (Indicador baseado na área real, conforme sua regra)
const custoM2Real = areaReal > 0 ? (custoMaterialUnit / areaReal) : 0;

// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// Matemática de VENDA - MARGEM ESPECÍFICA DA PV (1.8)
let vendaPv4x = 0;

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

if (whatsBool) {
  // ATENÇÃO: Multiplicador 1.8 para a PV!
  vendaPv4x = arredondarVenda(custoPvTotal * 1.8 * 1.06 * 1.06);
}

function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    
    custos: {
      pv_total: formatarBRL(custoPvTotal),
      custo_por_m2: formatarBRL(custoM2Real),
      acabamento_total: "R$ 0,00", // PV não tem acabamento separado neste fluxo
      instalacao: formatarBRL(instalacaoTotal)
    },
    
    vendas: {
      pv_4x: formatarBRL(vendaPv4x),
      acabamento_4x: "R$ 0,00",
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-pv::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-pv::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-pv::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-pv::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'PV', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  out = {
    responsavel: d.Responsavel, linha: 'PV', cliente: d.Cliente, whats: String(d.Whats),
    erro: false, quantidade: qtd,
    largura_original: Number(d.Larg), altura_original: Number(d.Alt),
    nomenclatura_comercial: cls,
    resumo_execucao: 'Persiana Vertical',
    custos: {
      material_detalhes: {
        altura_tecnica_usada: r4(kv.altura_tecnica), area_provavel: r4(kv.area_provisoria),
        area_cobrada: r4(kv.area_cobrada), preco_m2_planilha: r4(kv.preco_m2),
        custo_material_unitario_calculado: r4(kv.custo_material_unitario),
      },
      soma_unidade_total: r4(kv.custo_material_unitario),
      resumo_custos: {
        custo_pv_total: r4(kv.custo_pv_total), custo_por_m2_real: r4(kv.custo_por_m2_real),
        instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-pv::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
let precoM2Tec = 0, largUsadaTec = 0, custoEstruturaUnit = 0, custoAcabUnit = 0;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

const CAT = 'PV';
const arts = all('supa_artigos').filter(a => a.categoria === CAT);
const art = arts.find(a => norm(a.nome) === norm(ped.Tecido));
if (!art) {
  indisponivel = `Artigo "${ped.Tecido}" nao encontrado na categoria ${CAT}. Disponiveis: ${arts.map(a => a.nome).join(' | ')}`;
} else {
  linhas.push(`- ARTIGO "${art.nome}": preco_m2=${f2(art.preco)}`);
}


// ---- TOTAIS JA CALCULADOS (dupla trava de 1,50 aplicada aqui) ----
if (!indisponivel && art) {
  const QTD = Math.max(1, parseInt(ped.Qtd) || 1);
  const alturaTec = A < 1.50 ? 1.50 : A;
  const areaProv = L * alturaTec;
  const areaCobrada = areaProv < 1.50 ? 1.50 : areaProv;
  const custoUnit = areaCobrada * Number(art.preco);
  linhas.push(`- AREA JA CALCULADA: altura_tecnica=${alturaTec.toFixed(4)}, area_provisoria=${areaProv.toFixed(4)}, area_cobrada=${areaCobrada.toFixed(4)}`);
  linhas.push(`- CUSTOS JA CALCULADOS — COPIE EXATAMENTE, E PROIBIDO RECALCULAR:`);
  linhas.push(`    custo_material_unitario=${custoUnit.toFixed(4)}`);
  linhas.push(`    custo_pv_total=${(custoUnit * QTD).toFixed(4)}`);
  linhas.push(`    custo_por_m2_real=${(custoUnit / (L * A)).toFixed(4)}`);
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco }) }];

  },
  "sub-calc-ph-50mm::Code_Calculadora_PH_50": async function ($, $input, $getWorkflowStaticData, Date, console) {
let inputData = $input.first().json.output || $input.first().json.text || "{}";
let jsonData = {};

try {
  const allMatches = [...inputData.matchAll(/\{[\s\S]*?\}/g)].map(m => m[0]);
  const greedyMatch = inputData.match(/\{[\s\S]*\}/);
  const candidates = greedyMatch ? [greedyMatch[0], ...allMatches] : allMatches;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed.custos || parsed.responsavel || parsed.erro === true) {
        jsonData = parsed;
        break;
      }
    } catch (e) {}
  }

  if (!jsonData.custos && !jsonData.responsavel && !jsonData.erro) {
    const jsonMatch = inputData.match(/\{[\s\S]*\}/);
    jsonData = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(inputData);
  }
} catch (e) {
  return [{ json: { erro: true, mensagem: "Falha ao ler JSON do Agente." } }];
}

if (jsonData.erro) return [{ json: jsonData }];

const qtd = Number(jsonData.quantidade) || 1;
const largOrig = Number(jsonData.largura_original) || 0;
const altOrig = Number(jsonData.altura_original) || 0;
const areaM2 = Number(jsonData.custos?.ph_detalhes?.area_m2) || (largOrig * altOrig);
const resumoExecucao = jsonData.resumo_execucao || "Sem resumo.";

// CINTO DE SEGURANÇA: Conferência da matemática
const precoM2 = Number(jsonData.custos?.ph_detalhes?.preco_m2_planilha) || 0;
let custoPhUnit = Number(jsonData.custos?.ph_detalhes?.custo_ph_unitario_calculado) || 0;
if (custoPhUnit === precoM2 && areaM2 > 1) custoPhUnit = areaM2 * precoM2;

const precoBandoMl = Number(jsonData.custos?.bando_detalhes?.preco_ml_planilha) || 0;
let custoBandoUnit = Number(jsonData.custos?.bando_detalhes?.custo_bando_unitario_calculado) || 0;
if (custoBandoUnit === precoBandoMl && largOrig > 0) custoBandoUnit = largOrig * precoBandoMl;

const instalacaoTotal = Number(jsonData.custos?.resumo_custos?.instalacao_total)
  || Number($('Edit Fields').first().json.preco_instalacao_total)
  || 0;

// CUSTOS TOTAIS INTERNOS (Regra das Taxas Fixas)
const custoPhTotal = custoPhUnit * qtd;

// CINTO DE SEGURANCA: custo principal zerado = agente nao retornou dados validos
if (custoPhTotal === 0) {
  return [{ json: { erro: true, mensagem: "Custos zerados - verifique dados na planilha." } }];
}
let custoBandoTotal = 0;
if (custoBandoUnit > 0) {
    custoBandoTotal = (custoBandoUnit * qtd) + 29.77; // Taxa fixa somada apenas se houver bandô
}

const custoM2Real = areaM2 > 0 ? (custoPhUnit / areaM2) : 0;
// Le do Edit Fields (fonte confiavel) - o agente pode retornar numero de telefone no campo whats
const whatsBool = (String($('Edit Fields').first().json.Whats).toLowerCase() === 'true');

// MATEMÁTICA DE VENDA - MARGENS ESPECÍFICAS DA PH 50mm
let vendaPh4x = 0;
let vendaBando4x = 0;

function arredondarVenda(valor) {
  return Math.ceil(valor * 10) / 10;
}

if (whatsBool) {
  // PH 50mm: Custo * 1.95 * 1.07
  vendaPh4x = arredondarVenda(custoPhTotal * 1.95 * 1.07);
  
  if (custoBandoUnit > 0) {
    // Bandô: (Custo Bando Unit * qtd * 1.70 * 1.07) + (50 * 1.07)
    let bandoVar = (custoBandoUnit * qtd) * 1.70 * 1.07;
    let bandoFixo = 50.00 * 1.07;
    vendaBando4x = arredondarVenda(bandoVar + bandoFixo);
  }
}

function formatarBRL(valor) {
  if (isNaN(valor)) return "R$ 0,00";
  return "R$ " + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

return [{
  json: {
    responsavel: jsonData.responsavel,
    linha: jsonData.linha,
    cliente: jsonData.cliente,
    whats: whatsBool,
    erro: false,
    nomenclatura_comercial: jsonData.nomenclatura_comercial,
    quantidade: qtd,
    resumo_agente_calculo: resumoExecucao,
    
    custos: {
      ph_total: formatarBRL(custoPhTotal),
      bando_total: formatarBRL(custoBandoTotal),
      custo_por_m2: formatarBRL(custoM2Real),
      instalacao: formatarBRL(instalacaoTotal)
    },
    
    vendas: {
      ph_4x: formatarBRL(vendaPh4x),
      bando_4x: formatarBRL(vendaBando4x),
      instalacao: formatarBRL(instalacaoTotal)
    }
  }
}];
  },
  "sub-calc-ph-50mm::Code_Erro_Definitivo": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Erro_Definitivo
// Emite marcador de erro quando todas as tentativas falharam
const item = $input.first().json;

const modelo = item['Modelo de Persiana'] || item.modelo || item.tipo_persiana || 'desconhecido';
const cliente = item.Cliente || item.nome_cliente || item.responsavel || 'desconhecido';
const responsavel = item.Resp || item.responsavel || 'equipe';
const erroDeclarado = String(item._erro_declarado || '').trim();

return [{
  json: {
    erro: true,
    _erro_silencioso: true,
    modelo: modelo,
    cliente: cliente,
    responsavel: responsavel,
    tentativas: erroDeclarado ? 1 : 3,
    raw_output: item._output_invalido || '',
    motivo: erroDeclarado,
    mensagem: erroDeclarado || `Agente falhou após 3 tentativas — output inválido para ${modelo} do cliente ${cliente}`,
    nome_do_responsavel: responsavel,
    nome_do_cliente: cliente,
    custo: '0,00',
    custo_m2: '0,00',
    custo_acabamento: '0,00',
    valor_venda: '0,00',
    valor_instalacao: '0,00',
    resumo_curto_valor_ao_cliente: '',
    persiana_grupo: item.persiana_grupo || null,
    ambiente: item.ambiente || '',
    ambiente_index: item.ambiente_index || 0,
    total_ambientes: item.total_ambientes || 1,
    whats: false,
    _tipo: 'erro_silencioso',
  }
}];
  },
  "sub-calc-ph-50mm::Code_Validar_Output": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Code_Validar_Output v4 — strips markdown fences, string fallback, tool-call text detection
let rawOutput = $input.first().json.output || $input.first().json.text || '';

// 1. Remove markdown fences before parsing
const cleaned = rawOutput
  .replace(/^```(?:json)?s*/i, '')
  .replace(/s*```s*$/, '')
  .trim();

// 2. Parse: try cleaned first, then greedy regex
let jsonData = {};
try {
  jsonData = JSON.parse(cleaned);
} catch(e1) {
  try {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) jsonData = JSON.parse(m[0]);
  } catch(e2) {
    jsonData = {};
  }
}

// 3. Structural validation
// Detecta tool call Anthropic ({"type":"tool_use"}) E texto de tool call do Gemini ("Calling X with input:")
const isToolCallJson = !!(jsonData.type && jsonData.type === 'tool_use');
const isToolCallText = /^callings+w/i.test(cleaned) || /callings+(calculator|google|tool|buscar|planilha)/i.test(rawOutput);
const isToolCall = isToolCallJson || isToolCallText;

const temResponsavel = !!(jsonData.responsavel && jsonData.responsavel !== null && jsonData.responsavel !== '');
const temCustos = !!(jsonData.custos && typeof jsonData.custos === 'object');
const temCampoAlternativo = !!(
  jsonData.custo_total !== undefined ||
  jsonData.valor_venda !== undefined ||
  jsonData.custo_rolo_total !== undefined ||
  jsonData.resumo_calculo !== undefined
);

// 4. String fallback (handles edge cases where JSON.parse fails in sandbox)
const strTemResponsavel = rawOutput.includes('"responsavel"') &&
  !rawOutput.includes('"responsavel": null') &&
  !rawOutput.includes('"responsavel":null');
const strTemCustos = rawOutput.includes('"custos"') && (
  rawOutput.includes('custo_rolo_total') ||
  rawOutput.includes('custo_double_total') ||
  rawOutput.includes('custo_romana_total') ||
  rawOutput.includes('custo_vertical_total') ||
  rawOutput.includes('custo_horizontal_total') ||
  rawOutput.includes('custo_painel_total') ||
  rawOutput.includes('custo_cortina_total') ||
  rawOutput.includes('custo_motorizado_total') ||
  rawOutput.includes('instalacao_total') ||
  rawOutput.includes('custo_total')
);

// 18/09: recusa declarada pelo resolver (tecido/tipo que o modelo nao tem) NAO e output invalido.
// Vai direto pro erro definitivo levando o motivo INTEIRO — antes ele era cortado em 400 caracteres
// e o Roteador nao conseguia explicar nada ao cliente.
const erroDeclarado = (jsonData && jsonData.erro === true && jsonData.mensagem) ? String(jsonData.mensagem).trim() : '';

const isValido = (
  ((temResponsavel && (temCustos || temCampoAlternativo)) || (strTemResponsavel && strTemCustos))
  && !isToolCall
);

const dadosPedido = $('Edit Fields').first().json;

if (isValido) {
  return [{ json: { ...$input.first().json, _valido: true, Whats: $('Edit Fields').first().json.Whats } }];
} else {
  const retryCount = (dadosPedido._retry_count || 0) + 1;
  return [{
    json: {
      ...dadosPedido,
      _valido: false,
      Whats: $('Edit Fields').first().json.Whats,
      _output_invalido: rawOutput.slice(0, erroDeclarado ? 2000 : 400),
      _erro_declarado: erroDeclarado,
      _retry_count: retryCount,
      _parse_attempt: JSON.stringify({ temResponsavel, temCustos, temCampoAlternativo, strTemResponsavel, strTemCustos, isToolCall, isToolCallText }),
    }
  }];
}
  },
  "sub-calc-ph-50mm::Saida_Para_Agente": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Saida_Para_Agente — extrai apenas valor + opções do Code_Calculadora.
// Genérico para os 7 modelos: detecta automaticamente as chaves *_4x e *_total.
const calc = $input.first().json || {};
const vendas = calc.vendas || {};
const custos = calc.custos || {};
const pedido = $('Edit Fields').first().json || {};

function parseBRL(s) {
  if (s == null || s === '') return 0;
  if (typeof s === 'number') return s;
  return parseFloat(String(s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
}

// venda principal: *_4x ou *_4x_puro (exclui acabamento/bando/instalacao)
let vendaPrincipal = 0;
for (const k of Object.keys(vendas)) {
  if (/_4x(_puro)?$/.test(k) && !/acabamento|bando|instalacao/.test(k)) {
    vendaPrincipal = parseBRL(vendas[k]);
    break;
  }
}

// acabamento: acabamento_* ou bando_*
let vendaAcab = 0;
for (const k of Object.keys(vendas)) {
  if (/^(acabamento|bando)_/.test(k)) {
    vendaAcab = parseBRL(vendas[k]);
    break;
  }
}

const valorInst = parseBRL(vendas.instalacao);

// custo principal: *_total (exclui acabamento e instalacao)
let custoPrincipal = 0;
for (const k of Object.keys(custos)) {
  if (/_total$/.test(k) && !/acabamento|instalacao/.test(k)) {
    custoPrincipal = parseBRL(custos[k]);
    break;
  }
}


// motivo do erro (ex.: ferragem preta indisponivel) — para o roteador repassar a Stella
let motivo = '';
try {
  const raw = String(calc.resumo_agente_calculo || calc.resumo_execucao || calc.mensagem || '');
  const m = raw.match(/DADO INDISPONIVEL:\s*(.+)/i) || raw.match(/(Ferragem PRETA.+)/i);
  if (m) motivo = m[1].trim();
  else if (calc.erro === true && raw) motivo = raw.slice(0, 300);
} catch (e) {}

return [{
  json: {
    valor_venda:             vendaPrincipal,
    valor_venda_acabamento:  vendaAcab,
    valor_instalacao:        valorInst,
    acabamentos:             pedido.Acabamentos || '',
    instalacao_sob_consulta: pedido.instalacao_sob_consulta === true,
    custo:                   custoPrincipal,
    motivo: motivo,
    promocao: (String(calc.resumo_agente_calculo || '').match(/PROMOCAO ATIVA[^"\n]*/) || [null])[0],
  }
}];

  },
  "sub-calc-ph-50mm::code_custos | montar_json": async function ($, $input, $getWorkflowStaticData, Date, console) {

// code_custos | montar_json — substitui o Preificador (Gemini) nos CUSTOS.
// O resolver já calculou tudo; o agente só copiava números pro JSON.
// Aqui a cópia é código: mesmos campos, mesmos dígitos, zero token.
const d = $('code_dados | resolver_precos').first().json;
const bloco = String(d.bloco_precos || '');
const qtd = Math.max(1, parseInt(d.Qtd) || 1);
const inst = Number(d.preco_instalacao_total ?? 0);
const r4 = (x) => Number(Number(x ?? 0).toFixed(4));
const kv = {};
for (const m of bloco.matchAll(/([a-z0-9_]+)=(-?\d+(?:\.\d+)?)/g)) kv[m[1]] = Number(m[2]);
const tecidoEsc = (bloco.match(/Tecido escolhido: "([^"]+)"/) || [])[1];
const tec = String(tecidoEsc || d.Tecido || '');
const T = tec.toUpperCase();
const cls = /BLACKOUT|BLECAUTE|(^|[^A-Z])BK([^A-Z]|$)/.test(T) ? 'Blackout'
          : /SCREEN|TELA|SOLAR/.test(T) ? 'Tela Solar' : 'Decorativo';
const mInd = bloco.match(/DADO INDISPONIVEL:\s*([\s\S]*?)(?:\nRetorne|$)/);
let out;
if (mInd) {
  out = { responsavel: d.Responsavel, linha: 'Persiana Horizontal 50mm', cliente: d.Cliente,
          whats: String(d.Whats), erro: true, mensagem: mInd[1].trim(), quantidade: qtd };
} else {

  const modelo50 = (bloco.match(/- ARTIGO "(.+?) - [^"]*"/) || [,''])[1];
  out = {
    responsavel: d.Responsavel, linha: 'Persiana Horizontal 50mm', cliente: d.Cliente,
    whats: String(d.Whats), erro: false, quantidade: qtd,
    largura_original: Number(d.Larg), altura_original: Number(d.Alt),
    nomenclatura_comercial: modelo50 || String(d.Tecido || ''),
    resumo_execucao: `${qtd} persiana horizontal ${modelo50 || d.Tecido} de ${Number(d.Larg).toFixed(2)}m x ${Number(d.Alt).toFixed(2)}m`,
    custos: {
      ph_detalhes: {
        area_m2: r4(kv.area_m2), preco_m2_planilha: r4(kv.preco_m2),
        custo_ph_unitario_calculado: r4(kv.custo_ph_unitario),
      },
      bando_detalhes: {
        preco_ml_planilha: r4(kv.ml), custo_bando_unitario_calculado: r4(kv.custo_bando_unitario),
      },
      resumo_custos: {
        custo_ph_total: r4((kv.custo_ph_unitario ?? 0) * qtd),
        custo_bando_total: r4((kv.custo_bando_unitario ?? 0) * qtd),
        instalacao_total: inst,
      },
    },
  };

}
return [{ json: { output: JSON.stringify(out, null, 2) } }];

  },
  "sub-calc-ph-50mm::code_dados | resolver_precos": async function ($, $input, $getWorkflowStaticData, Date, console) {

const ped = $('Edit Fields').first().json;
const all = (n) => $(n).all().map(i => i.json).filter(j => j && Object.keys(j).length > 0);
const norm = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
const f2 = (v) => (Math.round((Number(v) + 1e-9) * 100) / 100).toFixed(2);
const L = Number(ped.Larg), A = Number(ped.Alt);
const linhas = [];
let indisponivel = null;
const up = (valores, alvo) => {
  const cand = [...new Set(valores.map(Number))].sort((a, b) => a - b).filter(v => v >= alvo - 1e-9);
  return cand.length ? cand[0] : null;
};

const itens = all('supa_ph50');
const alvo = norm(ped.Tecido);
let item = itens.find(i => norm(`${i.modelo} - ${i.cor}`) === alvo)
  || itens.find(i => alvo.includes(norm(i.cor)) && alvo.includes(norm(i.modelo)))
  || itens.find(i => alvo.includes(norm(i.cor)));
if (!item) {
  indisponivel = `Artigo/Cor "${ped.Tecido}" nao encontrado na tabela PH 50mm.`;
} else {
  const acab = norm(ped.Acabamentos);
  const usaFita = acab.includes('FITA');
  const preco = usaFita ? item.preco_fita : item.preco_cadarco;
  if (preco == null) {
    indisponivel = `"${item.modelo} ${item.cor}": sem preco para ${usaFita ? 'FITA' : 'CADARCO'}.`;
  } else {
    // CONTAS FEITAS AQUI (deterministico): o agente NAO deve multiplicar — so transcrever.
    const areaM2 = L * A;
    const custoPh = areaM2 * Number(preco);
    const bandoMl = item.bando_ml != null ? Number(item.bando_ml) : 0;
    const custoBando = bandoMl > 0 ? L * bandoMl : 0;
    linhas.push(`- ARTIGO "${item.modelo} - ${item.cor}" (${usaFita ? 'c/ FITA' : 'c/ CADARCO'}): preco_m2=${f2(preco)}`);
    linhas.push(`- AREA JA CALCULADA: area_m2=${areaM2.toFixed(4)} (${f2(L)} x ${f2(A)})`);
    linhas.push(`- CUSTO JA CALCULADO (use EXATAMENTE, NAO recalcule): custo_ph_unitario=${custoPh.toFixed(4)}`);
    linhas.push(`- BANDO (ml)=${f2(bandoMl)} -> CUSTO JA CALCULADO: custo_bando_unitario=${custoBando.toFixed(4)} (NAO recalcule)`);
  }
}

const bloco = indisponivel
  ? `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS\nDADO INDISPONIVEL: ${indisponivel}\nRetorne o JSON com erro: true e esta mensagem.`
  : `## DADOS PRE-BUSCADOS DO BANCO DE PRECOS (use EXATAMENTE estes valores; nao ha ferramenta de busca)\n${linhas.join('\n')}`;
return [{ json: Object.assign({}, ped, { bloco_precos: bloco }) }];

  },
  "sub-calc-cortina::code_calculadora": async function ($, $input, $getWorkflowStaticData, Date, console) {
// Stella | Calc Cortina — porta FIEL de src/lib/cortina.ts do dash (validado ao
// centavo contra os orcamentos reais da loja em 14/08/2026). NAO mude contas
// aqui sem mudar la: os dois motores precisam dar o MESMO centavo.
// Precos vem do Supabase (precos_cortina_tecidos / precos_cortina_valores) —
// nada de valor hardcodado. Varao duplo sem preco => recusa com motivo
// ("sob consulta"), nunca chute.

const r2 = (v) => Math.round((v + 1e-9) * 100) / 100;
const subirAoPasso = (v, passo) => Math.ceil(v / passo - 1e-9) * passo;
const fmtM = (v) => v.toFixed(2).replace('.', ',') + 'm';
const fmtRS = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const brl = (v) => {
  const n = Math.round(Number(v || 0) * 100) / 100;
  const p = n.toFixed(2).split('.');
  return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
};

const inp = $('Receber_Dados_Cortina - Trigger').first().json;
const tecidosAll = $('supa_tecidos').all().map(r => r.json);
const valores = $input.all().map(r => r.json);

const norm = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// O agente manda o nome como o cliente falou ("gaze de linho", "blackout 70").
// Casa por tokens: todos os tokens pedidos precisam aparecer no nome da tabela;
// empate resolve pelo mais barato (nunca cobrar mais por ambiguidade).
function acharTecido(nome, tipo) {
  const alvo = norm(nome);
  if (!alvo) return null;
  const doTipo = tecidosAll.filter(t => t.tipo === tipo);
  const exato = doTipo.find(t => norm(t.nome) === alvo);
  if (exato) return exato;
  const toks = alvo.split(' ').filter(x => x && x !== 'm' && x !== '3 00m');
  const candidatos = doTipo.filter(t => {
    const n = ' ' + norm(t.nome) + ' ';
    return toks.every(tk => n.indexOf(tk) >= 0);
  });
  if (candidatos.length) return candidatos.sort((a, b) => Number(a.preco) - Number(b.preco))[0];
  return null;
}
function maisBarato(tipo) {
  return tecidosAll.filter(t => t.tipo === tipo)
    .sort((a, b) => Number(a.preco) - Number(b.preco))[0] || null;
}

const param = (chave, padrao) => {
  const p = valores.find(v => v.chave === chave);
  const n = Number(p && p.valor);
  return p && p.valor != null && isFinite(n) ? n : padrao;
};
const paramOpcionalZero = (chave) => {
  const p = valores.find(v => v.chave === chave);
  const n = Number(p && p.valor);
  return p && p.valor != null && isFinite(n) ? n : null;
};
const paramOpcional = (chave) => {
  const p = valores.find(v => v.chave === chave);
  const n = Number(p && p.valor);
  return p && p.valor != null && isFinite(n) && n > 0 ? n : null;
};

const falha = (motivo) => [{ json: {
  tipo: 'cortina', valor_venda: 0, custo: 0, acabamentos: 'Sem',
  valor_venda_acabamento: 0, valor_instalacao: 0, instalacao_sob_consulta: false,
  motivo: motivo,
} }];

/* ── entrada ────────────────────────────────────────────────── */
const parseNum = (v) => {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return isFinite(n) ? n : 0;
};
const simNao = (v) => /^(1|true|sim|s|yes)$/i.test(String(v == null ? '' : v).trim());

const L = parseNum(inp.Larg != null ? inp.Larg : inp.Largura);
const A = parseNum(inp.Alt != null ? inp.Alt : inp.Altura);
const qtd = Math.max(1, Math.round(parseNum(inp.Qtd != null ? inp.Qtd : inp.Quantidade) || 1));
if (!(L > 0) || !(A > 0)) return falha('faltou a largura ou a altura da cortina');

const tipoRaw = norm(inp.cortina_tipo);
const modelo = tipoRaw.indexOf('preg') >= 0 ? 'pregas'
  : tipoRaw.indexOf('franz') >= 0 ? 'franzida' : 'wave';

const supRaw = norm(inp.cortina_suporte);
const suporte = supRaw.indexOf('varao') >= 0 || supRaw.indexOf('vara') >= 0
  ? (supRaw.indexOf('dupl') >= 0 ? 'varao_duplo' : 'varao_simples')
  : (supRaw.indexOf('dupl') >= 0 ? 'trilho_duplo' : 'trilho_simples');
const ROTULO_SUPORTE = { trilho_simples: 'Trilho simples', trilho_duplo: 'Trilho duplo', varao_simples: 'Varão simples', varao_duplo: 'Varão duplo' };
const CHAVE_SUPORTE = { trilho_simples: 'preco_trilho_simples', trilho_duplo: 'preco_trilho_duplo', varao_simples: 'preco_varao_simples', varao_duplo: 'preco_varao_duplo' };
const ehVarao = suporte === 'varao_simples' || suporte === 'varao_duplo';

const tecidoNome = String(inp.Tecido || '').trim();
const tecido = /mais\s*barato/i.test(tecidoNome) || !tecidoNome
  ? maisBarato('tecido')
  : acharTecido(tecidoNome, 'tecido');
if (!tecido) return falha('o tecido "' + tecidoNome + '" nao esta no catalogo de cortinas — os tecidos disponiveis sao: '
  + tecidosAll.filter(t => t.tipo === 'tecido').map(t => t.nome).join(', '));

const forroRaw = String(inp.cortina_forro || '').trim();
let forro = null;
if (forroRaw && !/^(nao|n|sem|0|false)$/i.test(forroRaw)) {
  forro = /^(sim|s|1|true|comum|forro)$/i.test(forroRaw) ? maisBarato('forro') : acharTecido(forroRaw, 'forro');
  if (!forro) return falha('o forro "' + forroRaw + '" nao esta no catalogo — os forros disponiveis sao: '
    + tecidosAll.filter(t => t.tipo === 'forro').map(t => t.nome).join(', '));
}

const franzido = simNao(inp.cortina_franzido);
const incluirColocacao = simNao(inp.cortina_colocacao);

// Ou o forro vai COSTURADO JUNTO, ou vira o PAINEL FRANZIDO atras — nunca os
// dois. Se o cliente pediu franzido, o forro informado e o painel de tras.
let franzidoTecido = null;
if (franzido) { franzidoTecido = forro; forro = null; }

/* ── consumo (identico ao motor do dash) ────────────────────── */
const observacoes = [];
const memorial = [];
const limite = param('altura_limite_wave', 2.8);
const larguraRolo = Number(tecido.largura_rolo) || param('largura_rolo_padrao', 3);
const irregular = A > limite;
const fator = modelo === 'wave'
  ? (irregular ? param('fator_wave_irregular', 3) : param('fator_wave_regular', 2.5))
  : param('fator_prega_franzida', 3);

const bruto = L * fator;
let consumo, alturas = null, corte = null;
if (!irregular) {
  consumo = bruto;
} else {
  const passo = param('passo_alturas', 0.5);
  const brutas = bruto / larguraRolo;
  alturas = subirAoPasso(brutas, passo);
  const entretelaCorte = modelo === 'franzida'
    ? param('acrescimo_entretela_franzido', 0.10)
    : param('acrescimo_entretela', 0.12);
  corte = A + entretelaCorte + param('acrescimo_barra', 0.18);
  consumo = alturas * corte;
  memorial.push(fmtM(bruto) + ' / ' + fmtM(larguraRolo) + ' = ' + String(alturas).replace('.', ',') + ' alturas de ' + fmtM(corte));
}
memorial.unshift(fmtM(L) + ' x ' + String(fator).replace('.', ',') + ' = ' + fmtM(bruto) + ' de tecido'
  + (modelo === 'wave' ? ' (Wave ' + (irregular ? 'irregular' : 'regular') + ')' : ''));

/* ── itens (sem arredondar; so no fim) ──────────────────────── */
const itens = [];
const add = (item, valor) => itens.push({ item: item, valor: valor });

add('Tecido ' + tecido.nome, consumo * Number(tecido.preco));
if (forro) add('Forro ' + forro.nome, consumo * Number(forro.preco));

const metragemMo = consumo * (forro ? 2 : 1);
const moFaixa = param('mo_metragem', 1.5);
const moValor = param('mo_valor', 40);
add('Mão de obra', metragemMo / moFaixa * moValor);

const fita = modelo === 'wave' ? param('preco_fita_wave', 31.4) : param('preco_franzidor', 2.5);
add(modelo === 'wave' ? 'Fita/entretela' : 'Franzidor', consumo * fita);

if (franzido) {
  const levaFita = paramOpcionalZero('franzido_leva_fita');
  const moIgual = paramOpcionalZero('franzido_mo_igual');
  if (levaFita == null || moIgual == null) {
    return falha('o painel franzido depende de configuracao pendente na tabela de precos (franzido leva fita / mo igual)');
  }
  const tecidoFr = (franzidoTecido || tecido);
  const fatorFr = Number(tecidoFr.fator_franzido) > 0 ? Number(tecidoFr.fator_franzido) : param('fator_franzido', 1.8);
  const consumoFr = L * fatorFr;
  memorial.push('franzido atras: ' + fmtM(L) + ' x ' + String(fatorFr).replace('.', ',') + ' = ' + fmtM(consumoFr));
  add('Franzido — ' + tecidoFr.nome, consumoFr * Number(tecidoFr.preco));
  if (moIgual === 1) add('Mão de obra do franzido', consumoFr / moFaixa * moValor);
  if (levaFita === 1) add('Franzidor do franzido', consumoFr * param('preco_franzidor', 2.5));
}

const precoSuporte = paramOpcional(CHAVE_SUPORTE[suporte]);
if (precoSuporte == null) {
  return falha(ROTULO_SUPORTE[suporte] + ' e SOB CONSULTA (ainda sem preco de tabela). '
    + 'Ofereca cotar com trilho duplo ou varao simples, ou diga que a equipe confirma o valor do '
    + ROTULO_SUPORTE[suporte].toLowerCase() + ' e retorna.');
}
let larguraSuporte = L;
if (ehVarao) {
  const passoVarao = param('passo_varao', 0.5);
  larguraSuporte = subirAoPasso(L, passoVarao);
}
add(ROTULO_SUPORTE[suporte], larguraSuporte * precoSuporte);

if (incluirColocacao) add('Colocação', param('preco_colocacao', 25) * L);

/* ── fechamento: arredonda SO agora ─────────────────────────── */
const subtotalCru = itens.reduce((s, i) => s + i.valor, 0) * qtd;
const subtotal = r2(subtotalCru);
const parcelado = r2(subtotalCru * (1 + param('acrescimo_parcelado_pct', 6) / 100));
const avista = r2(subtotalCru * (1 - param('desconto_avista_pct', 5) / 100));

const rotuloModelo = modelo === 'wave' ? 'Wave' : modelo === 'pregas' ? 'Pregas' : 'Franzida';
if (modelo !== 'wave') observacoes.push('Pregas/Franzida: regras da loja de 14/08, ainda sem orcamento real de prova — confira antes de fechar.');
if (ehVarao && larguraSuporte > L + 1e-9) observacoes.push('Varao vendido em barra de 0,5 em 0,5m: ' + fmtM(L) + ' vira ' + fmtM(larguraSuporte) + '.');
if (qtd > 1) observacoes.push('Valor de ' + qtd + ' cortinas iguais.');

return [{ json: {
  tipo: 'cortina',
  valor_venda: parcelado,          // padrao da loja: valor comercial em ate 4x
  custo: 0,
  acabamentos: 'Sem',
  valor_venda_acabamento: 0,
  valor_instalacao: 0,
  instalacao_sob_consulta: false,
  extras: {
    produto: 'Cortina ' + rotuloModelo,
    tecido: tecido.nome,
    forro: forro ? forro.nome : (franzido ? 'painel franzido atras' : null),
    suporte: ROTULO_SUPORTE[suporte],
    colocacao_inclusa: incluirColocacao,
    // colocacao NAO e "sob consulta": tem tabela (R$/m de largura). Quando nao
    // incluida, o agente oferece como opcional com este valor.
    colocacao_opcional: incluirColocacao ? null : r2(param('preco_colocacao', 25) * L * qtd),
    colocacao_opcional_fmt: incluirColocacao ? null : brl(r2(param('preco_colocacao', 25) * L * qtd)),
    subtotal: subtotal,
    parcelado: parcelado,
    parcelado_fmt: brl(parcelado),
    avista: avista,
    avista_fmt: brl(avista),
    consumo_m: r2(consumo),
    prazo: '20 a 25 dias uteis',
    memorial: memorial,
    observacoes: observacoes,
  },
} }];

  },
  "sub-calc-cortina::code_colapsar": async function ($, $input, $getWorkflowStaticData, Date, console) {
// colapsa para 1 item: o proximo getAll roda 1x, nao 1x por tecido
return [{ json: { total_tecidos: $input.all().length } }];
  },
}
