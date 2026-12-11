# Tabela de Preços — como deixar fácil de usar e de explicar

Só proposta. Nenhum arquivo de código foi alterado.
Base: `src/components/admin/TabPrecos.tsx`, `PrecosIA.tsx`, `PrecosGrid.tsx`, `src/hooks/usePrecos.ts`, `supabase/functions/precos-ia/index.ts` (worktree `revisao-orcamento`) e consulta de leitura ao banco em 10/12/2026.

## O que os dados dizem

| Fato medido | Consequência no desenho |
|---|---|
| `precos_auditoria` tem **42 registros, todos entre 02/08 e 16/08**. Nenhuma edição registrada em quase 4 meses | A tela é usada em rajadas (quando o fornecedor muda preço) e fica meses parada. Quem volta já esqueceu como funciona: ela precisa se explicar sozinha toda vez |
| Das 42: **37 pela grade, 5 pelo Assistente**. Stella fez 34 na grade e 2 no Assistente | A grade é o caminho real. O Assistente é a porta de entrada, mas quase não foi usado |
| Por tabela: motor 20, tecidos 14, ferragem 4, parâmetros 3, promoção 1 | Tecidos e Motor são onde se mexe. PH 50, Bandôs, Barra, Instalação, Romana, Cortinas: zero edição registrada |
| `precos_promocoes` está **vazia** hoje. Só há registro de 1 promoção criada (pela IA, em agosto) | Promoções é a 2ª aba da tela e quase não existe na prática |
| Ressalva: "Adicionar", promoção criada/removida pelo formulário e o vínculo tecido × modelo **não gravam auditoria** | O histórico é incompleto; os números acima são piso, não teto |
| Tamanhos: Tecidos 67 linhas (27 nomes), PV/PH 28, PH 50 40, Ferragens 64 componentes em 6 famílias, Romana 961 células (31×31), Bandôs 22 + 2, Barra 4 faixas, Instalação 7, Motor 29 + 18, Cortinas 12 + 27, Parâmetros 39 | Nada é grande. O problema não é volume, é entender o que cada número faz |
| As 6 pessoas com acesso são todas `is_admin` | "Custo de materiais (admin)" aparece para todo mundo; a trava não esconde nada de ninguém hoje |
| `precos_ferragem_escada` tem 0 linhas | O aviso "Esta família usa tabela de valores direta…" é código morto |
| 5 tecidos sem nenhum modelo marcado: BK MIAMI (creme, cinza, fendi, branco) e `DOUBLE PRETO` com um **TAB no fim do nome** | A tela não avisa. Tecido sem modelo fica fora da lista do orçamento por voz (`voz/orcar.ts`) e da busca "mais barato" da Amanda (`_amanda/orcamento.ts`) |
| `kitbox2_*` e `markup_atacado` não são lidos por nenhum motor | Dois grupos de Parâmetros são só ruído para a Stella |

## 1. Visão geral

O problema não é a tela ser grande, é ela falar a língua do sistema. A Stella conhece PV, PH, bandô e barra niveladora; o que ela não conhece é "Parâmetros", "markup", "cd1/cd2", "Base (R$/m)", "escada", "matriz", "tabela gerada", `acrescimo_entretela`, "DADOS_TECIDOS".
O segundo problema é que nenhuma aba diz **o que o número é**: quase tudo ali é custo de tabela (o cliente paga isso × margem × taxa), mas a coluna se chama "Preço"; em Cortinas é o contrário, o número já é o preço de venda.
O terceiro: 13 abas no mesmo nível e na ordem do banco, não na ordem do uso. "Promoções" (vazia) vem antes de "Tecidos" e "Motor" (onde se mexe de verdade).
O quarto: quem edita não tem como conferir o efeito. O histórico e o Desfazer moram escondidos dentro do Assistente, e o simulador é um botão solto no topo.
Como a tela é usada a cada dois ou três meses, o objetivo não é velocidade: é a pessoa reaprender em 30 segundos, sem o Lucca.

## 2. Navegação

### Proposta: 4 grupos com legenda, na ordem do uso

Mantém a faixa de abas (não precisa de segundo nível de clique), mas com uma legenda pequena em cima de cada grupo, no lugar dos tracinhos verticais de hoje, que não dizem nada.

| Grupo (legenda) | Abas | Hoje se chama |
|---|---|---|
| **Dia a dia** | Assistente · Tecidos · Promoções | Assistente · Promoções · Tecidos |
| **Persianas** | PV e PH 25mm · PH 50mm · Ferragens · Motorizado | PV / PH Alumínio · PH 50mm · Ferragens · Motor |
| **Acabamento e serviço** | Bandô · Barra niveladora · Instalação | Bandôs · Barra Niv. · Instalação |
| **Cortinas** | Cortinas | Cortinas |
| **Regras da loja** | Margens e taxas · Custo de compra | Parâmetros · Custo de materiais |

Decisões:
- **"Parâmetros" vira "Margens e taxas".** É o que tem lá dentro e é a palavra que a Stella usa.
- **"Barra Niv." vira "Barra niveladora".** Abreviação economiza 6 letras e custa uma pergunta.
- **"Motor" vira "Motorizado"** e vai para junto de Ferragens: é a ferragem da persiana motorizada, não um assunto à parte.
- **Tecidos antes de Promoções.** Promoção nasce de um tecido (o botão % da linha já faz isso).
- **"Custo de materiais" vira "Custo de compra"** e fica por último, com cadeado. Hoje confunde com o resto, que também é custo.
- **"Histórico" sai de dentro do Assistente** e vira um botão no topo, ao lado de "Baixar tabelas" (ver seção 3, Assistente). É a rede de segurança de todas as abas, não só da IA.
- **Não esconder abas por perfil agora.** Todo mundo é admin; esconder daria trabalho e não mudaria o que ninguém vê. O que se esconde é dentro das abas (blocos "ainda não em uso" e "regras de corte"), fechado por padrão.

### Uma frase fixa embaixo das abas

Em toda aba, a mesma linha no mesmo lugar, com duas informações:

> **O que é:** custo de tabela da ferragem. **O cliente paga:** isto × 2,8 × taxa do parcelamento. · [Testar no simulador →]

É a mudança de maior efeito por linha de código: responde "se eu mudar aqui, o que acontece?" sem ninguém explicar. O multiplicador vem de `precos_parametros`, que a tela já carrega; é só exibir, não recalcula nada.

## 3. Aba por aba

Impacto e esforço: A = alto, M = médio, B = baixo.

### Assistente (IA propõe, a pessoa confirma)
- **Hoje:** chat por texto ou áudio que prepara mudanças de preço, margem e promoção e só grava depois do "Aplicar"; ao lado, as 10 últimas alterações com "Desfazer". Também responde perguntas ("quais são as margens?").
- **Confunde:**
  - A saudação é um parágrafo de 60 palavras com "markup de venda" e três exemplos misturados. Ninguém lê.
  - A proposta mostra a chave crua: "Parâmetro `markup_venda`: 2,8 → 2,9".
  - O histórico diz "Nenhuma alteração pela IA ainda", mas lista as manuais também. A edição manual aparece como "Edição manual (tecidos): nome → X, tipo → blackout, largura → 1,6, preco → 45": mostra os 4 campos, não só o que mudou.
  - Ele não mexe em cortinas, não cadastra tecido novo e não marca modelo. Não avisa isso em lugar nenhum.
- **Melhoria:**
  1. Saudação de duas linhas + **4 exemplos clicáveis** que preenchem a caixa: "Subir o preço de um tecido", "Colocar um tecido em promoção", "Quais margens estamos usando?", "O que mudou este mês?". (A, B)
  2. Na proposta, trocar a chave pela descrição: "Margem de venda da persiana: 2,8 → 2,9". O `descricao` já vem do banco. (A, B)
  3. Uma linha abaixo de cada proposta de preço: "Na prática: persiana de custo R$ 100 passa de R$ X para R$ Y". (A, M; usa o motor, fica para a rodada 2)
  4. Histórico: título "Últimas alterações (manuais e pela IA)", mostrar só o campo que mudou, texto vazio "Nenhuma alteração ainda". (M, B)
  5. Uma frase fixa: "Ainda não faço: cortinas, cadastrar tecido novo, marcar modelo do tecido. Isso é direto na aba." (M, B)

### Tecidos
- **Hoje:** 67 linhas (27 tecidos × larguras de rolo) com categoria, largura, preço por m² e selo de promoção; embaixo, um bloco para marcar em quais modelos cada tecido entra.
- **Confunde:**
  - O mesmo nome repete até 4 vezes; parece duplicado.
  - "Preço/m²" é custo. O cliente paga 2,8× isso.
  - O texto de ajuda fala em "aba DADOS_TECIDOS", que é nome de planilha antiga.
  - A categoria "Tela Solar (genérico — evitar)" está na lista e nenhum tecido usa.
  - O bloco de modelos fica no fim da página, depois de 67 linhas, e exige escolher o tecido num select. 5 tecidos estão sem modelo e nada avisa.
  - **Renomear um tecido quebra o vínculo:** promoção e modelos apontam pelo nome (texto). E há 4 linhas para renomear.
  - **Apagar o preço salva R$ 0,00 sem aviso** (`parseFloat(...) || 0`; a conferência de "preço muito diferente" só roda quando o novo valor é maior que zero). Vale para toda grade.
- **Melhoria:**
  1. Colunas: "Tecido · Tipo · Largura do rolo · Custo por m² · Promoção". Frase fixa: "Cada largura de rolo tem seu custo. O orçamento usa o menor rolo que cobre a medida." (A, B)
  2. Mostrar o nome só na primeira linha de cada tecido (as demais com o nome apagado), para o olho ver 27 blocos e não 67 linhas. (M, B)
  3. Faixa âmbar no topo quando houver tecido sem modelo: "5 tecidos sem modelo marcado (a Amanda e o orçamento por voz não oferecem): BK MIAMI CREME…" com botão que rola até o bloco. (A, B)
  4. Tirar a opção "genérico — evitar" do select de edição e os chips de categoria com zero. Tirar a frase do DADOS_TECIDOS. (B, B)
  5. Bloquear salvar com preço vazio ou zero ("Falta o preço") em vez de gravar 0. É validação de tela, não mexe em cálculo. (A, B)
  6. Rodada 2: uma linha por tecido com as larguras como colunas (1,60 · 2,00 · 2,50 · 3,00) e os modelos como chips na própria linha. Resolve repetição, renomear e modelo de uma vez. (A, A)
  7. Dado a corrigir à mão: `DOUBLE PRETO` tem um TAB no fim do nome.

### Promoções
- **Hoje:** formulário (tecido, % de desconto, início, fim) e a lista com status ativa / agendada / expirada. Entra e sai sozinha nas datas. Só existe promoção por tecido.
- **Confunde:**
  - Os quatro campos numa linha sem rótulo; o campo "% desconto" não diz desconto sobre o quê.
  - Não mostra o resultado: quanto o m² fica.
  - Datas em branco quando se entra direto na aba (só vêm preenchidas pelo botão % da aba Tecidos).
  - Não dá para editar, só remover e criar de novo. Remover usa o `confirm()` do navegador.
- **Melhoria:**
  1. Rótulo em cima de cada campo e uma frase-resumo viva embaixo: "SCREEN 3% BEGE com 10% de desconto de 10/12 a 17/12. Custo por m² de R$ 45,00 para R$ 40,50." (A, B)
  2. Datas sempre pré-preenchidas (hoje e +7 dias) e atalhos "7 dias · até o fim do mês". (M, B)
  3. Lista vazia com instrução: "Nenhuma promoção. Escolha um tecido acima, ou clique no % ao lado do tecido na aba Tecidos." (M, B)
  4. Status com inicial maiúscula e ordem: ativas, agendadas, expiradas (expiradas recolhidas). (B, B)

### PV e PH 25mm (hoje "PV / PH Alumínio")
- **Hoje:** 28 artigos (20 PV, 8 PH Alumínio) com preço por m².
- **Confunde:** a coluna "Linha" (é o modelo); "Preço/m²" é custo; as duas linhas vêm misturadas numa lista só.
- **Melhoria:** dois chips de filtro "PV · 20" e "PH Alumínio · 8" como em Tecidos; colunas "Modelo · Artigo · Custo por m²"; frase fixa com a margem própria (× 1,8). (M, B)

### PH 50mm
- **Hoje:** 40 combinações de modelo × cor com quatro valores cada (cadarço, fita, bandô, aba).
- **Confunde:** nada diz que "Cadarço/m²" e "Fita/m²" são duas versões da mesma persiana (o cliente escolhe uma), nem que bandô e aba são extras.
- **Melhoria:** cabeçalho em dois níveis: "Persiana (por m²): com cadarço | com fita" e "Extras: bandô (por metro) | aba (por peça)". Filtro por modelo (Bamboo, Ecco, Imitação de Madeira, Lisa…). Frase fixa: "PH 50mm tem margem e taxa próprias (× 1,95)". (M, B)

### Ferragens
- **Hoje:** chips por família (Rolô branca 32/38/50mm, Rolô preta 38mm, Double branca/preta, Romana). Cada família mostra a tabela pronta por largura, calculada a partir dos componentes; os componentes ficam num painel fechado. Romana é uma grade 31×31 editável na célula.
- **Confunde:**
  - "Custo calculado: R$ X por metro + R$ Y fixo" e, logo abaixo, uma tabela cuja coluna se chama "Preço". É o mesmo custo.
  - "Tabela gerada", "Cobrança: Por metro / Fixo / Opcional (por par)", "ROMANA (matriz)", cabeçalho "A \ L".
  - Na Romana, clicar e sair da célula já salva, sem confirmação e sem aviso de valor estranho.
- **Melhoria:**
  1. Título da tabela: "Custo da ferragem por largura (calculado)" e coluna "Custo". Painel: "Mudar o valor de uma peça". Coluna "Cobrança" vira "Como entra na conta" com "A cada metro / Uma vez por persiana / Extra". (A, B)
  2. Chip "Romana" sem "(matriz)"; título "Custo da Romana: largura (em cima) × altura (do lado)"; cabeçalho "Altura ↓ / Largura →". (M, B)
  3. Na Romana, o mesmo aviso de "valor muito diferente" das outras grades. (M, B)
  4. Apagar o ramo morto da "tabela de valores direta" (0 linhas no banco). (B, B)

### Motorizado (hoje "Motor")
- **Hoje:** duas grades: estrutura por largura (29 linhas) e motores/controles/peças (18 itens).
- **Confunde:**
  - **É a aba mais editada e a mais difícil de ler.** Para a mesma largura há até 3 linhas, e o que as diferencia é só a coluna "Obs", que é texto livre e não editável: "tubo 53 + kit 53 (tabela da Stella 24/08)", "tubo 41 + kit 41, ate 3,00m sem juncao", "c junção" ou vazio.
  - A coluna "Altura" diz "Até 6,00" em quase tudo.
  - A coluna "Qtd" dos componentes: não achei nenhum cálculo que a leia. Se for estoque antigo da planilha, está no lugar errado.
- **Melhoria:**
  1. Separar a estrutura em blocos com título, agrupando pela Obs: "Tubo 41mm (até 3,00 m)", "Tubo 53mm", "Com junção". É só agrupamento na tela. (A, M)
  2. Os 4 itens sem Obs: o Lucca precisa dizer se ainda valem. Se não, saem; se sim, ganham nome.
  3. Esconder "Qtd" depois de confirmar que nada usa. (M, B)
  4. Agrupar componentes: "Motores" (4), "Controles" (3), "Peças" (11). (M, B)

### Bandô
- **Hoje:** duas tabelas prontas (branco e preto) por largura e um painel fechado com a fórmula.
- **Confunde:** o painel fala "largura × base + cadarços × (cd1 + cd2) + par"; colunas "Base (R$/m)", "Par (fixo)", "Cadarço 1", "Cadarço 2", "Escada por largura". "Preço" na tabela é custo.
- **Melhoria:** colunas "Perfil (por metro) · Par de tampas (por bandô) · Cadarço 1 · Cadarço 2"; a fórmula em português: "perfil × largura + cadarços + par de tampas"; "Escada por largura" vira "Quantos cadarços por largura". O Lucca confirma os nomes das peças com a Stella antes. (M, B)

### Barra niveladora (hoje "Barra Niv.")
- **Hoje:** tabela pronta de 1,00 a 6,00 m (51 linhas) e painel fechado com 2 preços e 4 faixas de presilha.
- **Confunde:** só o nome da aba e "Parâmetro" como título de coluna.
- **Melhoria:** nome por extenso; coluna "Parâmetro" vira "Peça". É a aba mais clara; serve de modelo para Bandô e Ferragens. (B, B)

### Instalação
- **Hoje:** 7 faixas com preço fixo; acima de 12 fica "sob consulta".
- **Confunde:** "De (ml) / Até (ml)". Não diz ml de quê.
- **Melhoria:** "De / Até (metros de largura somados no pedido)" (confirmar a regra com o Lucca) e a frase "Acima de 12 m o orçamento sai sem instalação, para combinar à parte". Mostrar "2,01" como "acima de 2". (M, B)

### Cortinas
- **Hoje:** tecidos e forros (12 linhas, 8 colunas, com custo de compra e margem só de leitura) e uma segunda grade de "valores e regras" (27 linhas).
- **Confunde:**
  - Aqui o número **já é o preço de venda**; no resto da tela é custo. Nada destaca essa diferença.
  - A segunda grade mostra a chave do banco como nome: `acrescimo_entretela_franzido`, `mo_metragem`, `franzido_leva_fita` (valor 0 ou 1). As descrições têm recado de programador ("Ainda NAO usado pelo motor", "Informativo, o motor nao usa") e caractere quebrado ("�").
  - Preço que a Stella muda (mão de obra R$ 40, colocação R$ 25/m, fita R$ 31,40) está misturado com regra de corte que ninguém deve tocar (fator Wave 2,5, passo de altura 0,5).
  - O texto manda corrigir custo em "Orçamentos → Custos → Materiais". Esse caminho mudou: hoje é a aba "Custo de materiais" desta mesma tela.
- **Melhoria:**
  1. Faixa no topo: "Em cortinas os valores já são o preço do cliente." (A, B)
  2. Segunda grade dividida em dois blocos por um mapa de rótulos no front (sem tocar no banco): **"Preços de cortina"** aberto (mão de obra, colocação, fita, franzidor, varão, desconto à vista, acréscimo do parcelado) e **"Regras de corte"** fechado, com "só mexa com o Lucca". Itens que o motor não usa somem da tela. (A, M)
  3. Tirar a coluna "Item" (chave); a descrição reescrita vira o nome. (A, B)
  4. Corrigir o caminho para "aba Custo de compra". (B, B)
  5. Na grade de tecidos, ordem "Nome · Uso · Venda por metro · Compra · Margem · Onde compra · Largura do rolo · Fator franzido": o que se edita primeiro, o que é leitura depois. (B, B)

### Margens e taxas (hoje "Parâmetros")
- **Hoje:** 9 grupos já bem organizados, com selo "usado no cálculo hoje" e para quais modelos vale. É a aba mais cuidada.
- **Confunde:**
  - "Markup", "× 2,8", "parcelamento²", "a taxa entra 2× na venda".
  - 14 linhas de "Custo da empresa parceira", 12 com o mesmo 1,4, ocupando mais da metade da tela.
  - Dois grupos "ainda não usado" (Kit Box v2, Atacado) com a frase "entra em vigor quando o prompt da Rolô for virado".
  - O aviso diz "dá pra desfazer no histórico do Assistente": manda a pessoa para outra aba.
- **Melhoria:**
  1. Em cada grupo, um exemplo com os números atuais: "Persiana de custo R$ 100: no cartão R$ X, à vista R$ Y". É a frase que substitui a explicação do Lucca. (A, M; conta simples com os parâmetros já carregados, mas vale conferir contra o simulador)
  2. "Markup" vira "margem (multiplicador)" nos textos; a taxa ganha a frase "embutida no preço para cobrir o parcelado em 4×". (M, B)
  3. Grupo da parceira fechado por padrão, mostrando só "Quase tudo × 1,4; bandôs × 1,2 · ver os 14". (M, B)
  4. Os dois grupos não usados vão para um bloco fechado "Guardado, ainda não vale". (M, B)
  5. O aviso aponta para o botão "Histórico" do topo. (B, B)

### Custo de compra (hoje "Custo de materiais")
- **Hoje:** catálogo de quanto a loja paga em cada material, por fornecedor (componente de Estoque carregado aqui).
- **Confunde:** o nome, ao lado de 11 abas que também são custo.
- **Melhoria:** renomear e pôr a frase "Quanto a loja paga ao fornecedor. Não muda preço de cliente; alimenta a margem das cortinas." Não revisei o componente por dentro (é de Estoque). (B, B)

### Vale para toda grade (`PrecosGrid`)
1. **Enter salva, Esc cancela.** Hoje só os ícones ✓ e ✕, sem texto. (M, B)
2. **Campo vazio não vira zero.** Bloquear com "Falta o valor". (A, B)
3. **Ao editar, o número aparece como "45.5"** (ponto) e na leitura como "R$ 45,50". Mostrar com vírgula no campo. (M, B)
4. **"Adicionar" grava linha com campos em branco** e não entra no histórico. Validar os obrigatórios; auditar a inclusão (rodada 2). (M, M)
5. Botão "Editar" como lápis + texto em todas as grades; lixeira só aparece ao passar o mouse. Excluir tecido é raro (6 vezes, todas num dia). (B, B)

## 4. Roteiro de explicação (depois das mudanças)

1. **"Aqui ficam os números que o orçamento usa."** Mudou aqui, o próximo orçamento (do dash, da Amanda e por voz) já sai com o valor novo. Não tem planilha para sincronizar.
2. **"Quase tudo aqui é custo de tabela, não preço de cliente."** A frase embaixo das abas diz quanto o cliente paga em cima. A única exceção é Cortinas, onde o número já é o preço.
3. **"O jeito mais fácil é pedir."** Na aba Assistente, escreva ou fale: "sobe o BK Nápoles para 48". Ele mostra o que vai mudar e só grava quando você apertar Aplicar.
4. **"O jeito direto é a aba do produto."** Dia a dia: Tecidos e Promoções. Clique em Editar, mude, Enter. Se o valor estiver muito fora, a tela pergunta antes.
5. **"Promoção se cria pelo % ao lado do tecido."** Escolhe o desconto e as datas; ela entra e sai sozinha.
6. **"Tabela pronta não se edita; edita-se a peça."** Em Ferragens, Bandô e Barra, a tabela por largura é calculada. Para mudar, abra "Mudar o valor de uma peça" e a tabela inteira se refaz.
7. **"Mudou? Teste."** Botão "Testar no simulador": faça um orçamento que você sabe o resultado e veja se bateu.
8. **"Errou? Histórico."** Botão Histórico no topo mostra quem mudou o quê e tem Desfazer. "Margens e taxas" muda todos os orçamentos de uma vez: ali só com certeza.

## 5. Rodada 1 recomendada

Um PR pequeno, só texto e organização de tela em `TabPrecos.tsx`, `PrecosIA.tsx` e `PrecosGrid.tsx`. Não toca em cálculo, banco, Edge Function nem nos hooks.

1. **Renomear e reordenar as abas** e trocar os tracinhos por legenda de grupo (tabela da seção 2). Manter os `id` (`parametros`, `barra`, `custos`…) para não quebrar `?secao=`.
2. **Frase fixa "O que é / O cliente paga"** em cada aba, com o multiplicador lido de `precos_parametros`, e o link "Testar no simulador" ali (sai do topo).
3. **Renomear colunas e títulos** conforme a seção 3: "Preço" vira "Custo" onde é custo; "Tabela gerada", "Escada", "matriz", "Base", "Par (fixo)", "ml", "Parâmetro", "Linha".
4. **Tirar texto de programador:** "DADOS_TECIDOS", "quando o prompt da Rolô for virado", "genérico — evitar", o caminho antigo "Orçamentos → Custos → Materiais", o ramo morto da ferragem.
5. **Cortinas:** faixa "já é o preço do cliente", sumir com a coluna de chave e dividir a segunda grade em "Preços de cortina" (aberto) e "Regras de corte" (fechado), por mapa de rótulos no front.
6. **Margens e taxas:** fechar o grupo da parceira e o bloco "ainda não vale".
7. **Assistente:** saudação curta com 4 exemplos clicáveis; descrição no lugar da chave na proposta; título e texto vazio do histórico corretos; frase do que ele ainda não faz.
8. **Grade:** Enter/Esc, vírgula no campo, e bloquear valor vazio ou zero em coluna de preço.
9. **Tecidos:** faixa "N tecidos sem modelo" e nome repetido apagado.

Fica para a rodada 2 (cada um é um PR próprio): histórico como botão no topo com auditoria de inclusão, promoção e vínculo; exemplo "custo R$ 100 vira R$ X" usando o motor; Tecidos com uma linha por tecido; Motorizado em blocos por tubo.

Precisa de resposta do Lucca antes: os 4 itens de estrutura motorizada sem observação ainda valem? A coluna "Qtd" do motor serve para quê? Os nomes das peças do bandô (perfil, par de tampas) estão certos? "ml" da instalação é a soma das larguras do pedido? E o TAB no nome `DOUBLE PRETO` e os 4 BK MIAMI sem modelo são correção de dado, à mão.
