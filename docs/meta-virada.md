# Virada do WhatsApp da loja para a API oficial da Meta

Roteiro para o dia em que a loja aprovar. Até lá nada muda: a caixa 5 (Uazapi) continua sendo a do
WhatsApp da loja, e a Amanda e a aba Conversas seguem como estão.

O modo é **coexistência**, o mesmo do MIP: o número continua no app WhatsApp Business do celular da
loja e passa a falar também pela API oficial. Base: o roteiro da CND no repo be-authority-ecossistema
(`clientes/cnd/conexao-whatsapp.md`) e a ligação da RV Financeira em 27/11/2026.

## O que já está pronto no dash (não precisa mexer no dia)

| Peça | Onde |
|---|---|
| Caixa nova vira uma linha em `caixas_whatsapp` com `canal = 'meta'` | migration 0039 |
| Janela de 24 h pelo `can_reply` do Chatwoot; fora dela, só modelo aprovado | `supabase/functions/conversas/acoes.ts` |
| Lista e envio de modelos aprovados (botão "Enviar modelo") | `Compositor.tsx`, `Modelos.tsx` |
| Thaís e Stella enviam com o nome delas: o dash escreve `*Thaís*` na primeira linha | `conversas_remetentes` (0041) |
| Entregue e lida chegam pelo webhook (na Uazapi ficava parado em "enviada") | `mensagens-chatwoot` |
| Erro da Meta em português, com a origem (conta, contato, modelo) | `src/lib/conversas/errosMeta.ts` |
| Resposta pelo celular da loja marcada como "do celular" (`external_echo`) | `mensagens-chatwoot/mapear.ts` |
| Áudio gravado na aba sai em OGG, o formato que a Meta aceita | `src/lib/conversas/audioOgg.ts` |

## Antes do dia (Lucca e loja)

1. **Portfólio empresarial da Sombrear na Meta** com um usuário de acesso total para quem vai fazer a
   ligação, e um **cartão** cadastrado. Só modelo é cobrado; resposta dentro das 24 h não.
2. **App WhatsApp Business atualizado** no celular da loja (2.24.17 ou mais novo).
3. **Desligar a mensagem de saudação automática** do app. Na coexistência ela volta como eco e
   pareceria resposta da equipe em toda conversa nova (aconteceu na RV Financeira).
4. **Número para os avisos internos.** Na ligação a Meta desconecta os aparelhos conectados do número
   da loja, e a instância da Uazapi é um deles: ela morre. Hoje saem por ela (workflow da Amanda,
   `X4m4xyhiekL36m8h`):
   - `whatsapp | grupo_handoff` e `code_handoff | pedido_ou_pessoa`: aviso no grupo da equipe;
   - `whatsapp | alerta_falha_agente`: alerta de falha;
   - `http_chatwoot | bando_audio` e `http_chatwoot | instalacao_audio`: os áudios do bandô e da
     instalação vão **direto para o cliente** pela Uazapi;
   - `http_uazapi | catalogo_info`: leitura do item do catálogo que o cliente clicou.

   Os avisos internos precisam de outra instância Uazapi num chip que não seja o da loja. Os áudios
   passam a sair pelo Chatwoot (anexo na conversa, como as fotos `bando_foto1/2` já fazem). O catálogo
   ou passa para a API da Meta ou fica sem o nome do produto (o fallback já existe).

   Na Amanda em código isso já está feito. Os avisos saem pela instância `AVISOS_*` e ficam registrados em
   `amanda_avisos`, e os áudios vão como anexo pelo Chatwoot. Falta só o chip, a instância e o JID do grupo.
5. **Modelos enviados para aprovação** (seção abaixo). A Meta leva de minutos a um dia.
6. **Assinatura da Amanda.** Na Uazapi, quem põe o nome "Atendente Amanda" é a integração; na Meta,
   ninguém assina. A Amanda em código já escreve `*Amanda*` na primeira linha de cada bolha, só nas caixas
   de `AMANDA_CAIXAS_META`. Não é preciso mexer no n8n.

## No dia

1. Chatwoot (conta 1) → Caixas de entrada → nova → **WhatsApp via Meta** → "conectar app WhatsApp
   Business existente". Confirmar no celular da loja e aceitar o compartilhamento do histórico.
2. Anotar o **id da caixa nova** (aparece na URL das configurações dela).
3. Conferir na Graph que o número ficou `is_on_biz_app: true` e `platform_type: CLOUD_API`.
4. No SQL Editor do Supabase SOMBREAR, um comando por vez (WAF):

   ```sql
   insert into public.caixas_whatsapp (inbox_id, nome, canal) values (<ID>, 'WhatsApp da loja (Meta)', 'meta');
   ```
   ```sql
   update public.caixas_whatsapp set ativa = false where inbox_id = 5;
   ```

   A caixa 5 fica só leitura: o histórico dela continua na aba.
5. **Webhook do espelho**: se a function `mensagens-chatwoot` ainda não foi publicada depois deste PR,
   publicar (é ela que reconhece o eco do celular na Meta). O webhook é da conta 1, então já cobre a caixa nova. Mandar uma mensagem de teste e
   ver a linha em `mensagens_sombrear` com o `inbox_id` novo.
6. **Amanda**: na caixa nova, quem responde é a **Amanda em código** (edge functions `amanda-entrada`
   e `amanda-resposta`), não o n8n. Siga a seção "Ligar no dia da Meta" de
   [`amanda-em-codigo.md`](amanda-em-codigo.md): SQL 0042, secrets, deploy com `--no-verify-jwt`, webhook com
   `?chave=` e mídia em `stella-midia`. Primeiro ela roda em **sombra**. Para ir a **ativo**, desligue antes o
   gatilho do n8n (`Webhook3`, caminho `Sombrear`) para a caixa nova, para as duas não responderem ao mesmo tempo.
   Teste com um número de fora antes de anunciar.
7. Pela aba Conversas, com a Thaís ou a Stella logada: responder uma conversa aberta (deve sair
   `*Thaís*` na primeira linha e ficar "entregue" e "lida") e, numa conversa com mais de 24 h, ver que
   só o botão de modelo aparece.

## Depois

- **Follow-up** (`KMvtQKzu5Pv7vt0W`) e **Retomada** (`c6odgFnMa04JKYBG`), os dois desligados: o
  follow-up já respeita a janela, mas envia pela Uazapi; trocar o envio pelo Chatwoot. A retomada cai
  fora das 24 h quase sempre, então o envio dela vira modelo (`retomada_combinada_v1`).
- **Histórico de 6 meses**: a Meta deixa puxar uma vez, nas primeiras 24 h, com
  `POST /<phone_number_id>/smb_app_data`. Nem o Chatwoot nem o MIP fazem isso; é opcional.
- Limites da coexistência: listas de transmissão ficam só leitura no celular, grupos não entram no
  Chatwoot e o envio é limitado a 20 mensagens por segundo.

## Modelos para pedir aprovação

Idioma `pt_BR`, sem variável no cabeçalho e sem botão com link variável (regra que o MIP aprendeu).
Os textos são rascunho para a loja aprovar.

| Nome | Categoria | Texto |
|---|---|---|
| `retomada_combinada_v1` | Marketing | Oi, {{1}}! Aqui é a Amanda, da Sombrear. Você pediu pra gente te chamar depois de {{2}}. Quer continuar o orçamento da sua persiana? |
| `orcamento_pronto_v1` | Utilidade | Oi, {{1}}! Seu orçamento da Sombrear está pronto. Posso te mandar os detalhes por aqui? |
| `pedido_pronto_v1` | Utilidade | Oi, {{1}}! Seu pedido {{2}} da Sombrear está pronto. Vamos combinar a entrega ou a instalação? |
| `continuar_atendimento_v1` | Utilidade | Oi, {{1}}! Aqui é a {{2}}, da Sombrear. Vi sua mensagem e queria continuar seu atendimento. Pode falar agora? |

O último é o que a Thaís e a Stella vão usar para voltar a uma conversa parada há mais de 24 h. Depois
de aprovados, eles aparecem sozinhos no botão "Enviar modelo" da aba.
