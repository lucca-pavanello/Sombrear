# Amanda em código

A Amanda (WhatsApp da Sombrear) hoje roda no n8n, no workflow `X4m4xyhiekL36m8h` ("Amanda | Agente principal"). Esta
versão em código vai **substituir o n8n no dia em que a loja conectar o WhatsApp à API oficial da Meta**
(coexistência). Até lá ela fica **desligada** (`amanda_controle.modo = 'desligado'`) e o n8n continua respondendo.

Decisão do Lucca de 28/11/2026: a Amanda não sai do n8n agora. Quando a loja for para a API oficial, ela já entra em código.

## Como está montada

| Peça | Onde |
|---|---|
| Foto do n8n vivo, tirada só com GET e sem tokens nem telefones: agente, CRM, Supervisor, os 7 precificadores e os subworkflows | `amanda/n8n-vivo/*.json`, `scripts/amanda/foto-n8n.mjs` |
| Os nós Code do n8n como funções TS com o **mesmo corpo**, mais os prompts e as expressões tirados da foto | `supabase/functions/_amanda/vivo/`, gerado por `scripts/amanda/gerar-vivo.mjs` |
| Laço do agente e adaptador do Muse, copiados do motor do MIP | `supabase/functions/_motor/`, copiados por `scripts/amanda/copiar-motor.mjs` |
| Orquestrador. Entrada: filtro, observador, mídia, lead e pilha. Resposta: rajada, handoff, Secretaria, bolhas e CRM | `supabase/functions/_amanda/amanda.ts` |
| As frases fixas do handoff (`code_handoff \| pedido_ou_pessoa`), rodando o código vivo | `_amanda/handoff.ts` |
| Ferramentas: `Calcular_Orçamento` (roteador mais as 8 calculadoras percorridas pela foto) e os 4 subagentes | `_amanda/orcamento.ts`, `_amanda/ferramentas.ts` |
| Extrator do CRM (`Amanda \| CRM`) | `_amanda/crm.ts` |
| O que muda na Meta: assinatura `*Amanda*`, janela de 24 h e pausa quando a equipe responde pelo celular | `_amanda/meta.ts` |
| Edge functions | `supabase/functions/amanda-entrada`, `supabase/functions/amanda-resposta` |
| Tabelas (`amanda_controle`, `_entrada`, `_trava`, `_estado`, `_execucoes`, `_avisos`) e 3 funções | `supabase/migrations/0042_amanda_em_codigo.sql` |
| Testes: paridade com a foto, handoff, orçamento, fluxo de ponta a ponta e borda | `src/lib/__tests__/amanda/` |

A Amanda lê o modo a cada mensagem:

- `desligado`: não faz nada.
- `sombra`: roda tudo, mas não envia mensagem, não grava memória, lead nem CRM, e não avisa ninguém. O que ela responderia fica em `amanda_execucoes`.
- `ativo`: responde.

### Copiar ou instalar o motor do MIP

**Copiei só o laço e o adaptador do modelo** (`modelo.ts` e `laco.ts`) em vez de rodar o `instalar.mjs`. As cópias
têm o cabeçalho "NÃO EDITAR", e o teste roda `copiar-motor.mjs --conferir` para garantir que estão iguais à origem.

Motivos para não instalar:

- O turno da Amanda é diferente do do Garimpo (`entradaDaIA`): tem citação, mídia, catálogo, a memória do cliente e o
  contexto do handoff.
- A memória continua na mesma `n8n_chat_histories` que o n8n usa. Assim a troca não apaga o histórico de ninguém.
- Os ganchos do motor (`revisarResposta`, `ajustarBolhas`, `aoJuntar`) não permitem trocar o turno nem cortar antes do
  modelo. O handoff precisa responder **sem chamar** o modelo.

Quando o motor do MIP mudar, rode `node scripts/amanda/copiar-motor.mjs` e depois os testes.

### Por que as calculadoras do n8n e não o simulador do dash

Por enquanto, a ferramenta de orçamento roda as calculadoras do próprio n8n, lidas da foto. O `simulador.ts` não
entrou no lugar delas por três motivos:

- A saída da ferramenta é o que o prompt da Secretaria lê.
- As calculadoras vivas têm regras que o simulador não tem: o aumento de +0,20 no vão, o "MAIS BARATO" por família,
  a Romana e a cortina.
- Se o motor de cálculo trocasse junto com a virada, não daria para saber qual das duas mudanças alterou um preço.

O teste garante que as calculadoras e o simulador dão o mesmo valor nos casos conferidos:

- Romana da venda do Fernando: R$ 677,70 + bandô R$ 195,60 = R$ 873,30.
- Rolo BK BRANCO 1,20 x 1,40: R$ 425,40.

A troca pelo simulador fica para depois da virada, em PR próprio.

### Diferenças de propósito em relação ao n8n

- A mensagem "Agent stopped due to max iterations." vira resposta vazia. No n8n, esse texto iria para o cliente.
- A memória é gravada uma vez por rodada, e não a cada tentativa da Secretaria.
- Os eventos de atividade do Chatwoot são ignorados. No n8n, o fallback do Switch1 deixava esses eventos passarem.
- Imagem que não baixa vira o texto de fallback, em vez de erro.
- Os áudios do bandô e da instalação vão como **anexo pelo Chatwoot**. No n8n eles iam como ptt pela Uazapi da loja, que morre na coexistência.
- Os avisos internos (grupo da equipe e alerta de falha) saem por **outra instância Uazapi** (`AVISOS_*`). Todos ficam registrados em `amanda_avisos`, mesmo os que não saíram.
- O Muse é chamado direto em `api.meta.ai`, como no motor do MIP. O n8n chama por um webhook de repasse. **No dia, conferir que a chave funciona direto.**

### Coisas que ficaram iguais ao vivo, mesmo parecendo erro

Essas coisas foram mantidas de propósito, para a virada não mudar o comportamento da Amanda:

- O ramo `if_tem_retomada` do CRM nunca roda.
- O modo "estreia" (LEGADO) do handoff expirou em 04/09 e continua expirado.
- `proximos_dias` calcula em UTC: às 15:15Z ele diz "Hoje é sábado ... às 15:15". A edge function também roda em UTC, então o resultado fica igual.
- No n8n, `{{ $now }}` sai em -05:00, e a data do lead novo usa esse fuso (`FUSO_N8N_HORAS`).
- No prompt, o dia da semana sai em inglês.

Mudar qualquer uma delas é uma decisão à parte, para depois da virada.

## Manter em dia enquanto o n8n responde

Se alguém mexer na Amanda do n8n antes da virada, refaça a foto e o código gerado:

```
node scripts/amanda/foto-n8n.mjs        # só GET; grava amanda/n8n-vivo
node scripts/amanda/gerar-vivo.mjs      # regera _amanda/vivo
npx vitest run src/lib/__tests__/amanda
```

Os dois scripts aceitam `--conferir`, que falha se a foto ou o código gerado estiverem desatualizados. Se uma calculadora
ganhar um tipo de nó novo, o teste "tipo de nó desconhecido" acusa, e é preciso ensinar esse nó ao `rodarCalculadora`.

## Ligar no dia da Meta

Siga o `docs/meta-virada.md` até a caixa nova existir. Depois:

1. **SQL.** Rode `supabase/migrations/0042_amanda_em_codigo.sql` no SQL Editor do SOMBREAR, **um comando por vez**
   por causa do WAF. A cópia para rodar à mão está em
   `~/_migrations_para_rodar/SOMBREAR__0042_amanda_em_codigo__tabelas_da_amanda_desligada.sql`. O último `select`
   tem que voltar `desligado`.
2. **Secrets.** Configure os secrets das functions em Supabase → Edge Functions → Secrets:

   | Secret | O quê |
   |---|---|
   | `AMANDA_CHAVE` | Chave longa e aleatória. Vai na URL do webhook (`?chave=`) |
   | `CHATWOOT_URL`, `CHATWOOT_TOKEN` | Token de **agent bot** ou do usuário da Amanda. O id dela vai em `AMANDA_USUARIO_IA` (hoje é 5) |
   | `AMANDA_CAIXAS` | Id da caixa nova. Só responde caixa que esteja **nas duas** variáveis, e o código recusa a caixa 5 mesmo que ela esteja no env (é do n8n) |
   | `AMANDA_CAIXAS_META` | Id da caixa nova. É onde sai a assinatura `*Amanda*` e vale a janela de 24 h |
   | `META_API_KEY_AGENTE` | Chave do Muse (a do nó "2.5Flash1") |
   | `OPENAI_API_KEY` | Só para transcrever áudio (whisper-1) |
   | `AVISOS_UAZAPI_URL`, `AVISOS_UAZAPI_TOKEN` | Instância Uazapi **num chip que não é o da loja** |
   | `AVISOS_GRUPO`, `AVISOS_ALERTA` | JID do grupo da equipe e número que recebe o alerta de falha |
   | `CATALOGO_UAZAPI_*` | Opcional. Sem eles, o clique no catálogo cai no fallback que já existe |

   Sem os `AVISOS_*`, os avisos não saem, mas ficam guardados em `amanda_avisos`.
3. **Mídia fixa.** Confira se o bucket público `stella-midia` tem `bando1.jpg`, `bando2.jpg`, `bando_audio.ogg`
   e `instalacao_audio.ogg`.
4. **Deploy.** Publique as duas functions, ainda em `desligado`:
   ```
   npx supabase functions deploy amanda-entrada --no-verify-jwt
   npx supabase functions deploy amanda-resposta --no-verify-jwt
   ```
5. **Webhook.** No Chatwoot (conta 1), vá em Integrações → Webhooks e crie um novo, com o evento `message_created` e
   a URL `https://<projeto>.supabase.co/functions/v1/amanda-entrada?chave=<AMANDA_CHAVE>`.
6. **Sombra.** Ligue com
   `update public.amanda_controle set modo = 'sombra', atualizado_por = '<nome>', atualizado_em = now() where id = 1;`.
   O n8n continua respondendo. Durante algumas horas ou um dia, compare em `amanda_execucoes` o que a versão em
   código responderia com o que o n8n respondeu.
7. **Ativo.** Faça os três passos no mesmo momento, nesta ordem:
   - desligue o gatilho do n8n para a caixa nova, para as duas não responderem ao mesmo tempo;
   - rode `update public.amanda_controle set modo = 'ativo' ...`;
   - teste com um número de fora.

   Confira que `*Amanda*` sai na primeira linha, que o handoff põe a etiqueta e avisa o grupo, e que uma resposta
   pelo celular da loja põe a etiqueta `humano`.
8. **Voltar atrás.** Ponha `modo = 'desligado'` e religue o gatilho do n8n. A memória fica na mesma tabela, então nada se perde.

## Testar IA (sub-aba do Agente IA)

Desde 10/12/2026 a equipe conversa com a Amanda pelo dash, em Agente IA › Testar IA, no molde da tela Testar IA do
CRM da MIP. A edge function `amanda-teste` roda o mesmo caminho da resposta (`_amanda/teste.ts`): frases fixas do
handoff, Secretaria com as 5 ferramentas, bolhas. Ela usa esta mesma cópia do n8n (`_amanda/vivo`), então **mudou o
prompt no n8n, refaça a foto e publique a function de novo**, senão o teste responde com o roteiro antigo (a tela
mostra a data da cópia).

- **Não envia nem grava nada da operação.** As portas do teste (`portasDeTeste`) só têm o modelo e a leitura de
  `precos_*` e `modelo_fotos_referencia`; qualquer escrita ou envio lança. A única tabela que a function escreve é
  `amanda_teste_feedback` (0044).
- **Não depende do `amanda_controle`.** O teste funciona com a Amanda em código desligada.
- **Corrigir vale só no teste.** A correção entra por cima do prompt nas próximas respostas do teste e fica como
  proposta pendente. Quem mantém a Amanda lê as pendentes, leva o que fizer sentido para o prompt do n8n e marca
  como aplicada (botão "Já apliquei", só admin, ou `incorporada_em`):

  ```sql
  select id, criado_em, autor, comentario, resposta, conversa from amanda_teste_feedback
   where nota = 'corrigir' and retirada_em is null and incorporada_em is null order by criado_em;
  ```
- **Frase fixa do handoff** aparece marcada como "resposta pronta do roteiro": ela vem do nó
  `code_handoff | pedido_ou_pessoa`, não do prompt, e correção nenhuma muda o texto dela no teste.
- **Modelo:** o do nó da Secretaria (`TEXTOS.modelo`). A chave é `META_API_KEY_AGENTE` se existir; hoje só existe
  `META_API_KEY` (a do dash), e a tela diz isso.
- **Nome de ferramenta com acento:** a API do Muse recusa `Calcular_Orçamento` (400). O teste manda
  `Calcular_Or_amento`, como o n8n. O caminho de produção (`amanda.ts`) ainda manda o nome com acento: corrigir
  antes de ligar a sombra.

Deploy: `npx supabase functions deploy amanda-teste --no-verify-jwt` (o JWT é conferido dentro da function).
