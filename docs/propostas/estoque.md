# Estoque — como deixar do tamanho do que a loja usa

Só proposta. Nenhum arquivo de código foi alterado.
Base: `src/components/tabs/TabEstoque.tsx`, `src/components/estoque/*`, sub-abas em `src/pages/Dashboard.tsx` (`ESTOQUE_SUBTABS`), worktree `revisao-orcamento`, e consulta de leitura ao banco em 10/12/2026.

## 1. O que os dados dizem

| Fato medido | Consequência no desenho |
|---|---|
| `estoque_movimentacoes`: **0 linhas**. `estoque_lotes` / `estoque_lote_itens` (entradas): **0**. `estoque_vendas` / `estoque_venda_itens`: **0** | Em 8 meses ninguém lançou uma entrada, uma saída ou uma venda. As abas Entradas e Vendas nunca foram usadas |
| `estoque_produtos`: 165 materiais, todos criados entre 19 e 27/04 e **nunca mais alterados** (último `updated_at` em 27/04) | A lista de materiais é uma contagem de abril, não o estoque de hoje |
| Dos 165: 73 com saldo (todos ferragem/acessório), **0 dos 61 tecidos com saldo**, 61 com custo, **0 com saldo e custo ao mesmo tempo**, 0 com preço de venda, 0 com localização, 0 com classe ABC, 0 com fornecedor | "Valor em estoque" mostra R$ 0,00. Curva ABC, giro, ROI, margem, cobertura e "o que comprar" não têm como calcular nada |
| `estoque_produtos_alerta`: **33 materiais** "abaixo do mínimo" | O número vermelho na aba Estoque (33) aparece todo dia, com base na contagem de abril. É alarme que ninguém atende |
| `estoque_vw_sugestao_compra`: 0 linhas | A tela Ações não sugere nada |
| `estoque_sobras`: **153 peças, 432 m²**, todas lançadas em 04/09 por importação (sem usuário), **todas ainda "disponível"**, nenhuma alterada depois. 107 são Tela Solar (70%) | Sobras é o único estoque de verdade que existe no sistema. Mas em 3 meses nenhuma peça foi marcada como vendida ou reservada |
| Mercado Livre: `precos_ml` 10 tecidos com preço (última mudança 05/09), `sobras_fotos` 6 fotos de **1 tecido** (Blackout Preto, 07/09), 1 peça publicada | A preparação parou em setembro. A trava continua sendo foto |
| `ml_tendencias_semana`: 670 linhas, 14 semanas, última **06/12**. `ml_anuncios_semana`: última **29/11** (a de 06/12 não veio; tendências pulou 13/09) | "A leitura de domingo" é a única parte da área que se atualiza sozinha. Ninguém é avisado quando o robô falha uma semana |
| `estoque_fornecedores`: 7. Três são de exemplo ("Fornecedor Exemplo", "Fornecedor Tecidos SP", "Distribuidora de Ferragens", de 14/04, com prazo). Os 4 reais (Alumitec, Corttex, Riotex, Tapeçaria Americana) entraram em outubro, **sem prazo de entrega** | Quem abre Fornecedores vê exemplo misturado com fornecedor de verdade |
| `estoque_localizacoes`: 6, todas de exemplo de 14/04 (Vitrine A1, Balcão…), nenhum material ligado a elas | Aba inteira sem uso |
| `estoque_config`: 5 parâmetros, nunca alterados desde 14/04 | Aba "Config." regula cálculos que não rodam |
| Catálogo de custos (`catalogo_itens` 216, `catalogo_documentos` 12, 18 compras escolhidas) é usado, mas mora na Tabela de Preços, não aqui | Já revisado lá. Não entra nesta proposta |
| 6 das 9 pessoas têm acesso ao Estoque (as 6 são admin) | Esconder por perfil não muda nada hoje |
| Componentes sem nenhum import: `LotesTable`, `NovoLoteForm`, `EstoqueMovimentacoesTable`, `EstoqueKPIGrid`, `EstoqueAnalises`, `AbcCurveChart` (cerca de 1.300 linhas) | Código morto. O `README.md` da pasta ainda descreve essa versão |

Não verifiquei se a Amanda (n8n) consulta `estoque_sobras`. Se consulta, a lista parada desde setembro também afeta o que ela oferece.

## 2. Diagnóstico

1. A área foi construída como um ERP completo (11 sub-abas, curva ABC, lote econômico, ROI, lead time), e a loja usa duas coisas: a lista de sobras e a leitura semanal do Mercado Livre.
2. A porta de entrada é a Visão Geral, com 10 cartões. Oito mostram "R$ 0,00", "—" ou zero. Quem abre conclui que está quebrado ou que deveria estar preenchendo algo.
3. O que funciona está no fim da fila: Sobras é a 7ª aba e Mercado Livre a 11ª, depois de "Config.".
4. Os nomes são de sistema, não de loja: "Lead time", "LEC", "Ponto de pedido", "Curva ABC", "Capital travado", "ROI", "Nível de acesso". E "Vendas" aqui não é o pedido do cliente, é uma segunda forma de registrar venda que ninguém usa.
5. Os avisos não pedem ação possível: o 33 vermelho vem de abril, Análises tem 7 painéis vazios pedindo "Registrar venda", Ações diz "Dados incompletos" em tudo. Aviso que não muda nunca deixa de ser lido, e aí o aviso que importa (peça parada, robô do ML que falhou) não existe.

## 3. Navegação

### Hoje (11 abas, na ordem em que foram construídas)

Visão Geral · Entradas · Vendas · Materiais · Fornecedores · Localizações · Sobras · Análises · Ações · Config. · Mercado Livre

### Proposta (5 abas em 2 grupos, mais uma gaveta)

Mesmo padrão da Tabela de Preços: uma linha só, com legenda pequena em cima de cada grupo.

| Grupo (legenda) | Abas | Hoje se chama | Por quê |
|---|---|---|---|
| **Dia a dia** | **Sobras** · **Mercado Livre** | Sobras · Mercado Livre | É o que tem dado e o que a Stella e o Gregório abrem. Sobras vira a tela inicial de `/estoque` |
| **Cadastro** | **Materiais** · **Fornecedores** · **Entradas** | Materiais · Fornecedores · Entradas | Fica visível porque é o caminho para um dia ter saldo de verdade, mas depois do dia a dia |
| **Ainda não em uso** (um botão "Mais" no fim da barra) | Resumo · Baixas avulsas · Onde fica · Análises · O que comprar · Ajustes de cálculo | Visão Geral · Vendas · Localizações · Análises · Ações · Config. | Nada é apagado e os endereços continuam funcionando. Só saem da frente |

Decisões:
- **Sobras abre primeiro.** Hoje `/estoque` cai na Visão Geral (em `Dashboard.tsx`, `|| 'visao-geral'`). Troca de uma palavra.
- **"Visão Geral" sai da frente** até existir movimento. Ela resume números que não existem.
- **"Vendas" vira "Baixas avulsas"** dentro de "Mais". A venda da loja já é o pedido; duas telas chamadas "venda" obrigam o Lucca a explicar a diferença toda vez.
- **"Ações" vira "O que comprar"** e **"Config." vira "Ajustes de cálculo"**. "Ações" não diz nada e "Config." abreviado custa uma pergunta.
- **"Localizações" vira "Onde fica".**
- **O número vermelho na aba Estoque some** enquanto não houver lançamento. Quando voltar, deve contar coisa que pede ação hoje (ver Rodada 2).
- **A gaveta "Mais" abre com uma frase**: "Estas telas dependem de lançar entradas e saídas de material. Como isso ainda não é feito, elas ficam vazias." É a explicação que o Lucca daria em voz alta.

Não proponho esconder por perfil: todos os 6 que entram são admin.

## 4. Por sub-aba

Impacto e esforço: A = alto, M = médio, B = baixo.

### Sobras (vira a 1ª)
- **Hoje:** tabela das 153 peças com busca, filtro por medida do vão, botões Vendida / Reservar / Editar e "Nova sobra". Tem um parágrafo de explicação em cima.
- **Problema:** é a tela mais útil e está na 7ª posição. Nenhuma das 153 mudou de situação desde 04/09, então ou não vendeu nada ou ninguém marca. O filtro por vão ("Largura / Altura") é a função principal e aparece como uma faixa discreta abaixo da busca.
- **Melhoria:**
  - Cabeçalho fixo no padrão da Tabela de Preços: "**O que é:** peças prontas que sobraram. **Medida:** é a da peça pronta, não a do vão." e "Como funciona" recolhível com o texto de hoje. (impacto M / esforço B)
  - "Tem peça que serve?" como primeiro bloco, grande, com os dois campos de medida. É a pergunta que a vendedora faz com o cliente na frente. (A / B)
  - Aviso acionável no topo: "153 peças disponíveis e nenhuma baixa desde 04/09. Se alguma já saiu, marque como vendida." com botão que mostra as mais antigas. É só leitura do que já está carregado. (A / B)
  - Resumo em uma linha (153 peças, 432 m², por tecido) no lugar de qualquer cartão. (B / B)

### Mercado Livre (2ª)
- **Hoje:** "A leitura de domingo" (o que procuraram, como foram os nossos anúncios) e a tabela de prontidão por tecido (preço + 4 fotos).
- **Problema:** o parágrafo de abertura fala de pixels, megabytes e "credencial"; a informação que decide ("0 de N tecidos prontos, falta foto") vem depois. Se o robô de domingo falha, a tela mostra a semana anterior sem dizer nada (a de anúncios de 06/12 não veio).
- **Melhoria:**
  - Aviso no topo quando a última semana tem mais de 8 dias: "A leitura de domingo não chegou esta semana." (A / B)
  - A frase de prontidão vira o cabeçalho; especificação de foto (tamanho, formato) vai para dentro do bloco de fotos, onde a pessoa está quando precisa dela. (M / B)
  - Ordenar a tabela por "o que falta menos": tecidos com preço e sem foto primeiro, com a situação escrita como tarefa ("faltam 4 fotos"). (M / B)

### Materiais (3ª)
- **Hoje:** tabela dos 165 materiais com 11 colunas (SKU, Tipo, Unidade, Estoque, Localização, Custo médio, Preço venda, ABC, Cobertura, Margem), filtros por coluna, exportar, "Contagem por foto".
- **Problema:** quatro colunas estão vazias para os 165 (Localização, Preço venda, ABC, Margem) e Cobertura não calcula sem saída. A tela não diz que os saldos são de abril.
- **Melhoria:**
  - Aviso no topo: "Saldos da contagem de 27/04. Nenhuma entrada ou saída lançada desde então." com o botão "Contagem por foto" ao lado, que é a forma mais barata de atualizar. (A / B)
  - Colunas padrão: Nome, Tipo, Estoque, Mínimo, Custo. As outras continuam no seletor "Colunas visíveis" que já existe, desligadas. (M / B)
  - Filtro pronto "Abaixo do mínimo (33)" no padrão neutro (borda e texto laranja quando selecionado), no lugar do painel de alertas da Visão Geral. (M / B)

### Fornecedores (4ª)
- **Hoje:** tabela com contato, prazo, pagamento, desconto, WhatsApp.
- **Problema:** 3 fornecedores de exemplo junto dos 4 reais; os 4 reais sem prazo de entrega. O subtítulo fala de "cálculos de quando comprar", que não rodam.
- **Melhoria:**
  - Aviso: "3 fornecedores são de exemplo. Desativar?" (usa o botão Remover que já existe, um por um ou os três). (M / B)
  - Trocar o subtítulo para o que a tela serve hoje: contato e condição de cada fornecedor. (B / B)

### Entradas (5ª)
- **Hoje:** formulário "Registrar entrada de material" e histórico das últimas 50.
- **Problema:** nunca usada. Título centralizado, diferente das outras abas. Não diz o que acontece depois de registrar.
- **Melhoria:** alinhar o cabeçalho à esquerda como as demais e pôr a frase "O que acontece: o saldo do material sobe e o custo médio é recalculado." (B / B). O resto depende da pergunta 1.

### Resumo (hoje Visão Geral) — vai para "Mais"
- **Hoje:** 10 cartões (Valor em estoque, ROI, Capital travado, Giro, Classe A, Sem venda 90 dias…) e o painel de alertas.
- **Problema:** 8 dos 10 vazios. "ROI Estoque" e "Capital travado" não são palavras da loja.
- **Melhoria:** nesta rodada, só sair da frente. Quando houver lançamento, voltar com 3 números (o que tem, o que falta, o que está parado) e não 10. (A / B agora, M depois)

### Baixas avulsas (hoje Vendas) — "Mais"
- **Hoje:** registrar venda de material com itens, desconto, vendedor.
- **Problema:** nome igual ao da venda de verdade; zero uso; bloqueia se o saldo for menor que a quantidade, e o saldo dos tecidos é zero.
- **Melhoria:** renomear e tirar da barra. (M / B)

### Onde fica (hoje Localizações) — "Mais"
- **Hoje:** cadastro de setor, prateleira, posição e "nível de acesso".
- **Problema:** 6 locais de exemplo, nenhum material ligado. É organização de loja de varejo, e a Sombrear produz sob medida.
- **Melhoria:** tirar da barra. Candidata a sumir de vez na Rodada 2. (B / B)

### Análises — "Mais"
- **Hoje:** 7 painéis (curva ABC, giro, fornecedor, rentáveis, categoria, localização, sazonalidade).
- **Problema:** os 7 vazios, cada um com seu botão "Registrar venda".
- **Melhoria:** tirar da barra. Não vale mexer por dentro agora. (M / B)

### O que comprar (hoje Ações, com Lead time, Mover, Sugestão, Ponto de pedido dentro) — "Mais"
- **Hoje:** "Saúde do cadastro" e 4 blocos de sugestão, cada um com tela de detalhe.
- **Problema:** tudo "Dados incompletos". "Saúde do cadastro" é, sem querer, a tela mais honesta da área: lista o que falta.
- **Melhoria:** tirar da barra. Na Rodada 2, a "Saúde do cadastro" pode virar o roteiro de implantação se a resposta à pergunta 1 for sim. (M / B)

### Ajustes de cálculo (hoje Config.) — "Mais"
- **Hoje:** 5 parâmetros (faixas de lead time, custo de pedido, taxa de estocagem, meses de histórico), com "Mude com cuidado".
- **Problema:** assusta e não afeta nada que esteja rodando.
- **Melhoria:** tirar da barra. (M / B)

### Assistente de estoque (botão flutuante de chat)
- **Hoje:** aparece em todas as sub-abas em produção.
- **Problema:** conversa sobre um estoque sem movimento. É mais um botão para explicar.
- **Melhoria:** depende da pergunta 4.

## 5. Rodadas

### Rodada 1 — um PR pequeno, sem banco e sem cálculo
1. Barra de sub-abas em 2 grupos com legenda (Dia a dia / Cadastro) e botão "Mais" com as 6 telas sem uso e a frase explicando por quê. Rotas iguais.
2. `/estoque` abre em Sobras.
3. Renomear: Vendas → Baixas avulsas, Ações → O que comprar, Config. → Ajustes de cálculo, Localizações → Onde fica, Visão Geral → Resumo.
4. Tirar o número vermelho (33) da aba Estoque.
5. Cabeçalho fixo "o que é" + "Como funciona" recolhível em Sobras, Mercado Livre, Materiais, Fornecedores e Entradas (hoje uns são centralizados, outros à esquerda, um não tem).
6. Três avisos acionáveis, todos calculados com dado que a tela já carrega: Sobras ("nenhuma baixa desde 04/09"), Materiais ("saldos de 27/04"), Mercado Livre ("leitura de domingo não chegou").
7. Sobras: "Tem peça que serve?" como primeiro bloco.
8. Materiais: colunas padrão reduzidas (as outras ficam no seletor).

Como conferir: abrir `/estoque` e cair em Sobras; contar 5 abas; nenhum cartão com "—" ou R$ 0,00 na primeira tela; os endereços antigos (`/estoque/analises` etc.) continuam abrindo.

### Rodada 2 — depende das respostas
- **Se a loja for controlar saldo:** escolher um caminho só. Minha recomendação é a contagem por foto mensal como único jeito de atualizar (ajuste de saldo), sem exigir entrada e saída a cada movimento, que ninguém fez em 8 meses. Baixa automática pelo pedido é o passo seguinte e mexe em cálculo e banco.
- **Se não for:** remover Baixas avulsas, Onde fica, Análises, O que comprar e Ajustes de cálculo da interface, e desativar os 3 fornecedores e os 6 locais de exemplo.
- **Sobras:** ao marcar "Vendida", pedir o pedido (liga a peça à venda); aviso de peça parada há mais de N dias; mostrar no Calcular quando existe sobra que serve na medida digitada.
- **Mercado Livre:** aviso por WhatsApp ao Lucca quando o robô de domingo falha (hoje só daria para ver abrindo a tela).
- **Limpeza:** apagar os 6 componentes sem uso e reescrever o `README.md` da pasta.
- **Número na aba Estoque:** voltar contando só o que pede ação hoje (por exemplo, sobras reservadas há mais de 7 dias).

## 6. Perguntas para o Lucca

1. A loja vai controlar saldo de material (alguém lança o que chega e o que sai), ou por enquanto Estoque é Sobras + Mercado Livre? Disso depende se as 6 telas da gaveta são "ainda não" ou "nunca".
2. Nenhuma das 153 sobras foi marcada como vendida ou reservada desde 04/09. Não saiu nenhuma mesmo, ou sai e ninguém marca? Quem deveria marcar: Stella ou Gregório?
3. "Vendas" do estoque pode sair da barra? Existe algum caso de venda de material avulso que não passa por pedido?
4. O assistente de estoque (botão de chat) fica ou esconde? E os 3 fornecedores e 6 locais de exemplo podem ser desativados?
