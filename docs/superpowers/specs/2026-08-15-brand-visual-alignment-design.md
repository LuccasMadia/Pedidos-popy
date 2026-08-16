# Alinhamento visual entre Pedidos e a Landing Page

## Contexto

Pedidos e a landing page (`../ladingpage`) são dois sites Next.js integrados que
representam a mesma marca (Popy Sucos), mas hoje têm identidades visuais
diferentes:

- `Pedidos/src/app/globals.css` declara um comentário dizendo que usa "os
  mesmos tokens de marca da landing page", mas os valores reais são uma
  paleta rosa/roxo inventada (`--brand-primary: #ff3d7f`,
  `--brand-dark: #241534`, etc.) que não existe na landing.
- A landing usa a paleta real da marca: creme `#fff8ea`, tinta `#191507`,
  verde `#1f6d3a` / `#8bc53f`, vermelho `#d81e2c` / `#7a0e14`, laranja
  `#f2711c` — confirmada pela logo oficial (`popy-logo.png`), que é laranja
  com detalhe verde.
- Pedidos não usa a logo em nenhum lugar; mostra apenas o texto "Popy" em
  `font-display`.
- As fontes (Baloo 2 + Inter) e o estilo de botão em pill (`rounded-full`) já
  são consistentes entre os dois projetos — não precisam mudar.

## Objetivo

Fazer o Pedidos usar a identidade visual real da Popy (cores, logo), sem
alterar a estrutura/layout do app (mobile-first, tab bar fixa), que é
propositalmente diferente do site de marketing.

## Escopo

### 1. Tokens de cor (`Pedidos/src/app/globals.css`)

Substituir os valores das custom properties, mantendo os nomes semânticos já
referenciados em todos os componentes (`brand-primary`, `brand-secondary`,
`brand-accent`, `brand-dark`, `brand-ink`, `brand-cream`, `background`,
`foreground`):

| Token Pedidos | Valor atual | Novo valor | Origem (landing) |
|---|---|---|---|
| `--brand-primary` | `#ff3d7f` | `#f2711c` | `--color-popy-orange` |
| `--brand-secondary` | `#ff9f1c` | `#d81e2c` | `--color-popy-red` |
| `--brand-accent` | `#7ed957` | `#8bc53f` | `--color-popy-green-light` |
| `--brand-dark` | `#241534` | `#191507` | `--color-ink` |
| `--brand-ink` | `#4a3b5c` | `#191507` | `--color-ink` |
| `--brand-cream` / `--background` | `#fffaf3` | `#fff8ea` | `--color-cream` |
| `--foreground` | `#241534` | `#191507` | `--color-ink` |

`--brand-dark` e `--brand-ink` passam a ter o mesmo valor (a landing usa uma
única cor de tinta, variando apenas a opacidade via classes Tailwind como
`/70`, já usadas no Pedidos).

Cores de status do kanban (não existem na landing, são específicas do
Pedidos):

| Token | Valor atual | Novo valor | Motivo |
|---|---|---|---|
| `--status-novo` | `#3b82f6` | sem mudança | azul é um sinal universal de "novo/info", não precisa vir da marca |
| `--status-preparo` | `#ff9f1c` | `#f2711c` | alinhar ao laranja exato da marca |
| `--status-pronto` | `#7ed957` | `#8bc53f` | alinhar ao verde exato da marca |
| `--status-entregue` | `#8c8296` | sem mudança | cinza neutro, ok |

Atualizar/remover o comentário no topo do arquivo que hoje descreve
incorretamente os tokens como já iguais aos da landing.

### 2. Logo

- Copiar `ladingpage/public/images/popy-logo.png` para
  `Pedidos/public/images/popy-logo.png`.
- Substituir o texto "Popy" (`<p className="font-display ...">Popy</p>`) pela
  imagem da logo (via `next/image`, mesmo padrão do `Header.tsx` da landing)
  nos seguintes pontos:
  - `AuthScreen.tsx` (tela de login/cadastro do cliente)
  - `app/page.tsx` (header do app principal, telas de pendente/rejeitado)
  - `app/admin/page.tsx` (`AdminLogin`, `AccessDenied`, `AdminDashboard` —
    esses continuam com o texto "Admin" ao lado/abaixo da logo, já que "Popy
    Admin" é um rótulo funcional, não a marca em si)

### 3. Cores dos sabores (`Pedidos/src/lib/data.ts`)

Alinhar os hex que têm equivalente direto na landing (`lib/content.ts`) para
os valores exatos:

| Sabor | Valor atual | Novo valor |
|---|---|---|
| Acerola | `#C31F27` | `#D81E2C` |
| Laranja com Acerola | `#D9662E` | `#F2711C` |
| Abacaxi com Hortelã | `#6FA33D` | `#8BC53F` |
| Laranja (exclusivo do Pedidos) | `#F2900C` | sem mudança — já é uma variação laranja compatível com a família de cores |

### 4. Tipografia

Nenhuma mudança — Baloo 2 (display) e Inter (sans) já são usadas nos dois
projetos.

## Fora de escopo

- Reestruturar o layout do Pedidos para se parecer com a landing (header fixo
  escuro, nav horizontal, etc.) — são tipos de aplicação diferentes
  (ferramenta de pedidos mobile-first vs. site de marketing com scroll).
- Mudar o conteúdo/copy do Pedidos.
- Qualquer mudança em `ladingpage` — o fluxo é sempre landing → fonte da
  verdade → Pedidos herda.

## Verificação

- `npm run dev` no Pedidos e navegar pelas telas: login/cadastro, novo
  pedido, pedidos, admin (login, vendas, pedidos, cadastros) — conferir que a
  logo aparece corretamente e que não sobrou nenhum tom rosa/roxo antigo.
- Comparar lado a lado com a landing rodando (`npm run dev` em
  `ladingpage`) para checar a paridade de cor/tipografia.
