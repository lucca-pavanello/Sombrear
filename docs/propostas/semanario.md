# Semanário — como deixar a tela calma

Só proposta. Nenhum arquivo do projeto foi alterado.
Base: `src/components/tabs/TabFechamento.tsx` (worktree `revisao-orcamento`), o trabalho não commitado do checkout principal (`src/lib/semanario.ts`) e consulta de leitura ao banco em 10/12/2026.

## O que os dados dizem (muda a conversa)

| Fato medido | Consequência no desenho |
|---|---|
| 146 itens fechados = **59 pedidos** (2,5 itens por pedido; 120 itens já têm `pedido_id`) | A tela pode ter 59 linhas em vez de 146 sem perder nada |
| **139 de 146** têm "cliente pagou" diferente do calculado | Ajuste é a regra. Riscar o calculado em toda linha marca o normal como exceção |
| **126 de 146** mostram "seria X%"; só **23** diferem 10 pontos ou mais | O aviso dispara em 86% das linhas, então não avisa nada |
| "Custo total" = "A pagar à parceira" em **100%** das vendas (R$ 89.513 nos dois; nenhuma venda fora da parceira) | Um dos dois cards é cópia do outro |
| `origem` está vazia nas 146 vendas | O selo de origem nunca aparece; o campo no painel de ajuste não é usado |
| Lançamento acontece **em lote**: 16 dias de lançamento em 4 meses (ex.: 23/11 = 13 itens, 06/11 = 22, 05/11 = 21). 122 dos 146 foram lançados pelo usuário Gregório, 23 pela Stella | A unidade real de trabalho é o "lote da semana", não o ano corrido |
| Última venda: 23/11. Hoje é 10/12 | O padrão "Este mês" abre **vazio**; por isso ele troca para "Este ano" e leva as 146 linhas na cara |
| 126 de 146 sem `data_pedido`; 129 sem `numero_pedido` | A coluna "Pedido" é quase toda traço; a data mostrada é, na prática, a de lançamento |
| Não existe coluna nem tabela de "pago à parceira" (`valor_parceiro_pago` é o valor ajustado, não um "já paguei") | Status de pagamento à parceira é funcionalidade nova, não reorganização |

## 1. Diagnóstico — por que assusta

1. **O período padrão não serve.** "Este mês" vem vazio, o usuário cai em "Este ano" e a tela vira um extrato de 146 linhas sem nenhuma quebra. O nome da aba é Semanário e nada nela é semanal.
2. **A mesma conta aparece três vezes.** Cards no topo, rodapé "Total do período" e, dentro dos cards, "Custo total" repetindo "A pagar à parceira". São 4 cards para 3 números (entrou, saiu, sobrou).
3. **Quatro cards, quatro cores, todos com fundo tingido.** Laranja, âmbar, cinza e verde disputando o primeiro olhar; nenhum ganha. E o card laranja com fundo laranja contraria a regra da marca.
4. **Os subtítulos dos cards são notas de auditoria.** "143 com ajuste manual" e "sem os ajustes seria 53%" respondem perguntas que ninguém faz ao abrir a tela.
5. **11 colunas com divisória vertical em todas.** Data, Pedido, Cliente, Produto, Medidas, Cliente pagou, Pagamento, À parceira, Sobra, %, ações. Medidas e Pagamento não ajudam a decidir quanto pagar à parceira nem quanto sobrou; são detalhe do item.
6. **Dois valores por célula.** Riscado + negrito entre parênteses em "Cliente pagou" (95% das linhas) e às vezes em "À parceira"; "56% / seria 58%" na coluna %. Cada linha carrega até 6 números de dinheiro onde bastam 3.
7. **Cor em tudo.** Coluna inteira âmbar, coluna inteira verde em negrito, % âmbar quando "mudou", pagamento âmbar quando difere. Quando 4 colunas são coloridas, cor deixa de significar "olhe aqui".
8. **Barra de ações com 6 controles do mesmo peso.** Período, De, Até, Nova venda, PDF, Agrupar itens. "Agrupar itens" é conserto de legado (26 itens soltos) e ocupa lugar de ação diária. O trabalho não commitado ainda soma um 7º controle ("Filtrar por: data de envio / data do pedido") e uma 2ª linha "Enviado dd/mm" em cada linha — vai no sentido contrário do pedido.
9. **Dois ícones por linha** (lápis e lixeira) = ~290 alvos de clique visíveis no ano. Apagar venda é raro e está sempre à mostra.
10. **Rodapé com três frases de legenda** explicando o riscado e os parênteses. Se a tela precisa de manual embaixo, a tela está complicada.

## 2. Proposta principal — "Semana em foco, pedido em uma linha"

Uma ideia só: **a primeira dobra responde três perguntas — quanto entrou, quanto vai para a parceira, quanto sobra — para uma semana, com um pedido por linha.** Todo o resto continua existindo, a um clique.

### Hierarquia

**Primeira dobra**
- Título "Semanário" (sem breadcrumb e sem subtítulo; a faixa de resumo já explica a tela).
- **Navegador de semana**: `‹  17 a 23 de nov  ›`, abrindo na **última semana que tem venda** (não na semana do calendário, que hoje estaria vazia). Ao lado, o mesmo segmentado da nova lista de pedidos: `Semana · Mês · Tudo`.
- **Uma ação primária**: "Nova venda". PDF, "Agrupar itens" e "Escolher datas" vão para um menu `⋯` (o `Flutuante` da lista de pedidos já faz isso).
- **Uma faixa de resumo com 3 números**, num cartão neutro só: Cliente pagou · À parceira · Sobra. Cor apenas no número da Sobra (verde). O percentual vai pequeno ao lado da sobra ("55%"). Sem "Custo total", sem contagem de ajustes, sem "seria".
- **Tabela de pedidos, 5 colunas**: Cliente · Itens · Cliente pagou · À parceira · Sobra. Sem divisórias verticais, texto alinhado à esquerda e números à direita (como `LinhaPedido`).

**Um clique (expandir a linha, igual à lista de pedidos)**
- Itens do pedido com modelo, tecido, medidas, forma de pagamento.
- "Calculado × pago" (o que hoje é o riscado) em uma linha discreta: "Calculado R$ 792,50 · desconto de R$ 42,50".
- Custo item a item e o formulário de ajuste (os de hoje, sem mudança).
- Excluir venda/pedido (só admin), dentro do detalhe.

**Sai da tela**
- Card "Custo total". Volta sozinho no dia em que existir venda com custo fora da parceira (hoje são zero): aí o número da parceira ganha a nota "+ R$ X de outros custos".
- Rodapé "Total do período" (a faixa de resumo já é o total).
- As três frases de legenda (viram `title` nos cabeçalhos).
- Coluna "%" e coluna "Pagamento" e coluna "Medidas" e coluna "Pedido" (nº do pedido vira subtítulo do cliente quando existir; hoje existe em 17 de 146).
- Selo de origem (sempre vazio).

### Como ficam Mês e Tudo

Linhas **agrupadas por semana**, cada semana com cabeçalho-subtotal; só a mais recente abre expandida, as outras ficam fechadas em uma linha. "Tudo" vira ~14 linhas em vez de 146, e o usuário abre a semana que quer conferir.

### Sinal de ajuste que realmente avisa

Trocar "riscado em todas" por **um ponto âmbar só quando a sobra cai 10 pontos ou mais** em relação ao calculado (hoje: 23 linhas em vez de 126). O limiar é a pergunta 3.

### Esboço

```
                               Semanário

   ‹   17 a 23 de nov   ›       [ Semana | Mês | Tudo ]      [+ Nova venda]  [⋯]

 ┌──────────────────────────────────────────────────────────────────────────────┐
 │  CLIENTE PAGOU              À PARCEIRA                SOBRA PARA A LOJA      │
 │  R$ 11.126,00               R$ 5.004,00               R$ 6.122,00   55%      │
 │  5 pedidos · 13 itens                                 (verde só no número)   │
 └──────────────────────────────────────────────────────────────────────────────┘

 ┌──────────────────────────────────────────────────────────────────────────────┐
 │  Cliente                 Itens            Cliente pagou   À parceira   Sobra │
 │ ──────────────────────────────────────────────────────────────────────────── │
 │ ⌄ Maria Lúcia            3 · Rolo           R$ 2.480,00   R$ 1.120,00  1.360 │
 │   23/11 · ped. 412                                                           │
 │ ⌄ Condomínio Aurora      5 · Rolo, Romana   R$ 4.910,00   R$ 2.230,00  2.680 │
 │   23/11                                                                      │
 │ ⌃ João Pedro           ● 2 · Rolo           R$ 1.350,00   R$   790,00    560 │
 │   23/11                                                                      │
 │   ┌────────────────────────────────────────────────────────────────────────┐ │
 │   │ Rolo · BK Pinpoint · 1,60×2,10   à vista    750,00    420,00    330,00 │ │
 │   │ Rolo · Tela Solar 5% · 1,20×1,40 à vista    600,00    370,00    230,00 │ │
 │   │ Calculado R$ 1.590,00 · desconto de R$ 240,00 · sobra seria 50%        │ │
 │   │                               [Ver custo item a item]  [Ajustar]  [⋯]  │ │
 │   └────────────────────────────────────────────────────────────────────────┘ │
 │ ⌄ Ana Beatriz            1 · Rolo           R$   890,00   R$   410,00    480 │
 │ ⌄ Rafael Souza           2 · Rolo Motoriz.  R$ 1.496,00   R$   454,00  1.042 │
 └──────────────────────────────────────────────────────────────────────────────┘
   ● = sobra 10 pontos abaixo do calculado

 Modo "Mês" / "Tudo":
 │ ⌃ 17 a 23 nov    5 pedidos       R$ 11.126,00   R$ 5.004,00   R$ 6.122,00   │
 │      (pedidos da semana aqui dentro)                                        │
 │ ⌄ 10 a 16 nov    3 pedidos       R$ 11.342,00   R$ 5.268,00   R$ 6.074,00   │
 │ ⌄ 03 a 09 nov    4 pedidos       R$ 10.587,00   R$ 5.409,00   R$ 5.178,00   │
 │ ⌄ 27/10 a 02/11 16 pedidos       R$ 43.508,00   R$20.044,00   R$23.464,00   │
```
(nomes e valores por linha são ilustrativos; os subtotais por semana são os reais do banco.)

### Fase 2, só se o Lucca confirmar: "paguei a parceira"

Cada cabeçalho de semana ganha um estado: `A pagar R$ 5.004,00  [Marcar como pago]` → `Pago em 25/11`. Com isso o primeiro número da tela pode virar o que ele realmente quer saber: **"Em aberto com a parceira: R$ X"**. Exige banco novo (uma tabela `pagamentos_parceira` por semana, ou `parceira_paga_em` por item) — hoje não existe nada disso, então fica fora da limpeza visual e depende da pergunta 1.

### Custo da proposta

Sem mudança de banco na fase 1. É reorganização de `TabFechamento.tsx`: o agrupamento por pedido já existe (`grupos`), o padrão de linha que abre já existe (`LinhaPedido`/`DetalhePedido`), o menu `⋯` já existe (`Flutuante`). O que é novo: agrupar por semana, navegador de semana, "última semana com venda" como padrão. Bom momento para quebrar o arquivo de 1.223 linhas em `semanario/Resumo`, `semanario/LinhaVenda`, `semanario/DetalheVenda`.

## 3. Melhorias menores e independentes (impacto × esforço)

| # | Mudança | Impacto | Esforço |
|---|---|---|---|
| 1 | Abrir na última semana/mês **com venda** em vez de "Este mês" vazio | Alto | Baixo |
| 2 | Remover o card "Custo total" (4 → 3) | Alto | Mínimo |
| 3 | Tirar "N com ajuste manual" e "sem os ajustes seria X%" dos cards | Alto | Mínimo |
| 4 | Cards neutros (`kpi.acento.neutro`), cor só no número da Sobra; some o fundo laranja | Alto | Mínimo |
| 5 | Parar de riscar valor: mostrar só o que foi pago; o calculado vai para o `title`/detalhe | Alto | Baixo |
| 6 | "seria X%" só com diferença de 10 pontos ou mais (126 → 23 linhas) ou só no detalhe | Médio | Mínimo |
| 7 | Tirar as divisórias verticais (`[&_td+td]:border-l`) e alinhar texto à esquerda, número à direita | Médio | Mínimo |
| 8 | Esconder colunas "Medidas" e "Pagamento" (vão para o detalhe); nº do pedido vira subtítulo do cliente | Médio | Baixo |
| 9 | PDF e "Agrupar itens" num menu `⋯`; De/Até só aparecem em "Escolher datas" | Médio | Baixo |
| 10 | Lixeira sai da linha e vai para dentro do painel de ajuste | Médio | Baixo |
| 11 | Remover o rodapé "Total do período" **ou** os cards — não os dois | Médio | Mínimo |
| 12 | Trocar as 3 frases de legenda por `title` nos cabeçalhos | Baixo | Mínimo |
| 13 | Colunas À parceira e Sobra em cor de texto normal; verde só na Sobra, sem negrito na coluna inteira | Médio | Mínimo |
| 14 | Remover breadcrumb "Dashboard › Semanário" e o subtítulo | Baixo | Mínimo |
| 15 | Não expor o seletor "Filtrar por data de envio/pedido" (trabalho não commitado): escolher uma base e fixar | Médio | Baixo |
| 16 | Esconder o campo "De onde veio este cliente" do painel de ajuste enquanto ninguém usa (0 de 146) | Baixo | Mínimo |

Os itens 1 a 7 juntos, sem a proposta principal, já tiram a maior parte do susto e cabem em um PR pequeno.

## 4. Perguntas que só o Lucca responde

1. **Como é o acerto com a parceira?** Paga toda semana o total do lote, ou por pedido/quando entrega? Quer marcar "paguei" no dash e ver "em aberto com a parceira" (fase 2), ou esse controle vive fora e a tela só precisa do total?
2. **O que é "a semana" de uma venda:** o dia em que foi lançada no dash (lote) ou a data do pedido? Hoje 126 de 146 não têm data do pedido, então na prática é o dia do lançamento. Fixar uma resposta elimina o seletor "Filtrar por".
3. **O "calculado × pago" ainda serve para alguma coisa no dia a dia?** Como quase toda venda tem ajuste, a sugestão é sumir com o riscado e avisar só quando a sobra cair 10 pontos ou mais. 10 é um bom corte, ou prefere outro (ou nenhum aviso)?
4. **Quem usa a tela e para quê:** quem lança (Gregório/Stella) precisa ver sobra e %? Se não, quem não é admin pode ver só Cliente · Itens · Cliente pagou, e a conferência (parceira, sobra) fica para o admin.
