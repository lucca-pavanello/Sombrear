# Design System — Sombrear Dashboard

Fonte de verdade das decisões visuais. Toda tela nova deve usar estes tokens e padrões — divergiu, é drift.

## Cor

Tokens HSL em `src/index.css` (`:root` + `.dark`), mapeados no `tailwind.config.ts`. **Nunca hardcodar cor fora daqui.**

- **Marca**: `--primary` = `25 82% 51%` = **#E8701A exato** (logo, botões primários, seleção, gráficos via `hsl(var(--primary))`). Gradiente oficial: `bg-brand-gradient` (#E8701A → #C45E14). Sombra de marca: `shadow-brand`.
- **Semânticos**: `background`, `card`, `border`, `muted`, `muted-foreground`, `destructive`, `ring`. Estados de negócio: emerald = fechado/ok, amber = atenção/espera, destructive = erro/ruptura, violet/blue = categorias secundárias.
- **Estratégia**: Restrained — neutros + um acento (laranja) em ≤10% da superfície. Gráficos podem usar a rampa da marca (#E8701A, #C45E14, #F59E0B, âmbares).
- Texto cinza sobre fundo colorido: proibido — usar tom da própria cor do fundo ou token semântico.

### Contraste (WCAG AA — verificado matematicamente em 2026-08-03)

- Texto normal precisa de **≥4,5:1** contra o fundo onde vive; UI/texto grande ≥3:1.
- `muted-foreground` foi calibrado pra passar AA sobre card, background E chips (`muted`): claro `220 10% 43%`, escuro `220 10% 60%`. **Não clarear** sem recalcular.
- `destructive` no dark é `0 72% 62%` (texto de erro legível). No claro, `0 72% 51%`.
- **Piso de opacidade para texto informativo**: `foreground/65` (≈5,5:1). Opacidades de `muted-foreground` em texto são proibidas (caem abaixo de 4:1 rápido). Profundidade visual = escala `foreground/85 → /75 → /65 → muted-foreground`.
- **Trade-off aceito de marca**: branco sobre `primary` (#E8701A) = 3,08:1 — passa como UI/large (3:1), não como texto normal estrito. Botões da marca mantêm texto branco `font-semibold` (decisão consciente, padrão de mercado em marcas laranja). Não usar branco sobre primary em texto longo/pequeno.

## Tipografia

- **Inter** (font-sans) para tudo de UI; **Space Grotesk** (font-display) apenas em valores de KPI e títulos de marca. Não introduzir terceira família.
- Escala fixa (rem), ratio apertado: títulos de card `text-sm font-semibold`, valores KPI `text-xl/2xl font-bold font-display`, corpo `text-sm`, metadados `text-xs text-muted-foreground`.
- Números em colunas: `tabular-nums`. Reticências: `…` (nunca `...`). Loading sempre termina em `…`.

## Espaçamento & raio

- Escala Tailwind (múltiplos de 4px); gaps padrão: `gap-3` em grids de KPI, `gap-4` em forms, `px-4 py-3` em células.
- Raios: cards usam `.superficie` (5px em cima, 16px embaixo; ver Persiana), `rounded-lg` para botões/inputs, `rounded-full` para pills/badges (`--radius: 0.75rem`).

## Primitivas base (`src/components/ui/primitives.tsx`)

- **`<Button>`** — variants `primary | brand | outline | ghost | destructive`, sizes `sm | md | lg`, props `loading` (spinner) e `fullWidth`. Foco visível, active:scale e disabled já embutidos. **Não escrever botão com classes soltas em componente novo.**
- **`<SectionTitle>`** — título de card/seção no padrão `font-display text-sm font-semibold tracking-wide` com ícone opcional e slot à direita.
- **`<EmptyState>`** — ícone + título + dica que ensina (nunca "Sem dados" seco).
- Migração: telas existentes adotam as primitivas quando forem tocadas; novas telas nascem com elas.

## Receitas compartilhadas (`src/components/shared/estilos.ts`) — 2026-08-19

Campo, tabela e controle segmentado têm **uma** receita, com valor exato, neste arquivo. Antes cada tela copiava a string e completava do seu jeito: 5 cabeçalhos de tabela, 4 inputs, 3 rótulos, 9 trilhos de segmentado — a mesma coisa, diferente em cada aba. **Tela nova importa daqui; variação nova entra lá, com nome.** Não copiar a string pro componente.

| peça | export | receita |
|---|---|---|
| rótulo de campo | `rotulo` | `text-[11px] font-bold uppercase tracking-wider text-foreground/50` |
| input / select | `campo` | `rounded-lg border bg-background px-3.5 py-3 text-base sm:text-sm font-medium` + hover/focus/disabled. **16px no celular** (iOS não dá zoom no foco), 14px no desktop |
| input em linha de tabela | `campoCompacto` | `rounded-md px-2 py-1.5 text-sm`, mesmo foco |
| busca com ícone | `campoBusca` | `rounded-lg py-2 pl-9 text-sm` |
| `<th>` | `tabela.th` | `px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground` (+ `thOrdenavel` se clicável) |
| `<tr>` do thead | `tabela.theadRow` | `border-b border-border bg-muted/40` |
| `<tr>` do tbody | `tabela.tr` | `border-b border-border/60 last:border-0 hover:bg-muted/20` |
| `<td>` | `tabela.td` / `tdApagado` | `px-4 py-3 text-sm` / 12px apagado pra data e id |
| régua vertical | `tabela.regua` | `border-r border-border/40` — **opcional**, só em tabela larga e numérica (Estoque, Agente IA) |
| matriz de marcação | `tabela.theadRowMatriz/thMatriz/reguaMatriz` | Permissões: cabeçalho `bg-muted` + `border-b-2`, título 12px bold centrado, divisória cheia, colunas de mesma largura |
| segmentado | `segmentado.trilho/item/ativo/inativo` | trilho `rounded-xl bg-muted/60 p-1`; ativo **`bg-card text-primary`** — nunca `bg-primary` (primária cheia é botão de ação, não seleção) |
| card | `cartao` | `.superficie` (ver Persiana) — filtros usam o mesmo, **sem `border-2`** |
| card de KPI | `kpi.cartao/acento/chip/rotulo/valor/sub` | composição da Lista: **centrado, chip do ícone em cima, rótulo 11px caixa alta, número `text-2xl font-display`**. Acento = `border-{cor}/25 + bg-{cor}/[0.07]`, cor é significado (primário/emerald/amber/neutro). Estoque mantém a composição dele (tem tendência) com a mesma tipografia |

**Alinhamento de coluna: tudo centrado** — cabeçalho e célula. É o que a Lista, Fechamento, Agente IA, Estoque, Relatórios e Custos fazem (Custos foi alinhado em 2026-08-19). Matrizes de preço A×L do admin mantêm a grade inteira (são planilha de verdade).

**Atenção numa linha = banho de fundo, nunca listra lateral.** `bg-amber-500/[0.08]` pra "pede humano", `bg-amber-500/5` pra espera longa, `bg-primary/[0.06]` pra "você". O `border-l-2` que existia no Agente IA e no Painel Admin saiu em 2026-08-19.

## Persiana: a linguagem visual (12/2026)

O dash parecia template ("quadradão"). A forma agora vem do que a loja vende; as classes moram em
`src/index.css`, bloco "Persiana". A luz vem sempre do alto.

| Peça | Classe | Onde |
|---|---|---|
| Bandô | `.bando` | barra do topo, grafite nos dois temas; diz onde você está |
| Lâmina de aba | `.lamina-aba` + `data-ativa` | sub-abas: pendem do bandô, a ativa desce e acende a barra |
| Régua de ações | `.regua-acoes` (via `AcoesDaArea`) | botões principais da tela, presos no bandô |
| Tecido | `.superficie` | todo card |
| Trilho | `.superficie-trilho` | só a tabela ou lista principal da tela, não em card de texto |
| Barra de peso | `.kpi-tecido` + `[--peso:…]` | número: a cor fica no pé |

- **Pouca linha.** Atrás de texto o tecido é liso. Lâmina desenhada só na beirada do cartão principal da Home
  (com lâminas em todos os cartões a loja achou confuso, 22/12/2026).
- **Home é para entrar**: o foco são os cartões das áreas. Orçamento, Conversas, Semanário, Preços e Estoque são
  cartões; Agente IA e Relatórios são faixas menores no fim. Conteúdo centralizado, e o "Acessar" (`.area-acao`) tem
  cara de botão e acende com o cartão inteiro. Sem quadro de número: o dono achou inútil ali (22/12/2026).
- **"Para resolver" e "Próximas entregas"** são avisos: fundo translúcido, sem trilho nem sombra, letra menor. É a única
  exceção ao `.superficie`, de propósito.
- Grafite (`--grafite`) é material, não acento: bandô, trilho. Laranja segue só em ícone, texto, barra e luz.
- Movimento: só `transform`/`opacity`; nada de `backdrop-filter` ou gradiente animado em área grande.

## Componentes

- **Cards**: `superficie`. Acento de variante = a barra de peso no pé (`kpi-tecido` + `[--peso:cor]`), nunca o fundo. **Listra lateral (border-l grosso) é proibida.**
- **Linhas de alerta em tabela**: banho de fundo (`bg-destructive/[0.07]` etc. — ver `estoque/theme.ts`), nunca listra.
- **Botões**: primário `bg-primary text-white rounded-lg`; todos com `active:scale-95` + `focus-visible:ring-2 focus-visible:ring-ring/60`.
- **Loading**: skeleton (`skeleton-shimmer`) espelhando o layout real — nunca spinner no meio do conteúdo. Skeleton e conteúdo usam o MESMO grid (sem layout shift).
- **Empty states**: ícone + frase que ensina de onde vêm os dados.
- **Forms**: `grid-cols-2` com `col-span-2 sm:col-span-1` para empilhar no mobile; label = `rotulo`, campo = `campo` (receitas acima).

## Motion

- 150–250ms; easing `ease-out` ou `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-quint). **Sem bounce/elastic/overshoot.**
- Animar só `transform`/`opacity` (indicador de aba usa translateX+scaleX; dots de digitação usam `.typing-dot`).
- Motion comunica estado (chegou dado novo → pulse; fechou negócio → flash verde) — não decoração.
- `prefers-reduced-motion` respeitado globalmente (bloco no fim do `index.css`).

## Dark mode

- Classe `.dark` + `colorScheme` nativo (useTheme). Todo token tem par dark. Grays fixos (`text-gray-N`) são proibidos — usar `text-foreground`/`text-muted-foreground` com opacidades.

## Página pública (exceção de registro)

`OrcamentoPublico.tsx` é brand-light standalone: sempre clara, laranja #E8701A literal, mobile-first, sem dependência dos tokens dark.
