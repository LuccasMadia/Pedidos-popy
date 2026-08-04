# Área admin com dashboard de vendas, controle de pedidos e cadastros

**Data:** 2026-08-04
**Status:** Aprovado, aguardando plano de implementação

## Contexto

O `/admin` (ver `docs/superpowers/specs/2026-07-31-b2b-signup-admin-approval-design.md`) hoje é uma tela única: fila de cadastros pendentes com Aprovar/Rejeitar. O painel de pedidos do cliente (`src/app/page.tsx`) gerencia pedidos só em `useState` local — nunca persistem no Postgres, cada aba do navegador começa do zero com os 3 pedidos mock de `src/lib/data.ts`. Não existe hoje nenhuma visão de vendas nem de pedidos entre clientes diferentes.

Para o admin ter dashboards de vendas reais e um controle de pedidos que mostre pedidos de todos os clientes, pedidos precisam passar a ser dados de banco, não estado de componente.

## Objetivo

1. Persistir pedidos no Postgres (tabelas próprias da aplicação, sem ORM, mesmo padrão de `pg.Pool` já usado).
2. Reestruturar `/admin` em 3 abas: **Vendas** (dashboard), **Pedidos** (controle de todos os pedidos) e **Cadastros** (fila de aprovação, agora mostrando todos os status).
3. Cadastros: todo usuário novo aparece na aba Cadastros com um badge de status (Pendente/Aprovado/Rejeitado) — não só os pendentes.
4. Cliente sem aprovação continua sem acesso ao painel de pedidos (gate já existe em `page.tsx`, não muda).

## 1. Modelo de dados

Duas tabelas novas, criadas por uma migração SQL própria da aplicação (`migrations/0001_orders.sql`, aplicada manualmente com `psql $DATABASE_URL -f migrations/0001_orders.sql` — não usa a CLI do better-auth, que só gerencia as tabelas de auth):

```sql
create sequence order_number_seq start with 104;

create table "order" (
  id text primary key,
  customer_id text not null references "user"(id),
  end_customer_name text not null,
  status text not null default 'novo' check (status in ('novo', 'preparo', 'pronto', 'entregue')),
  total numeric(10,2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table order_item (
  id serial primary key,
  order_id text not null references "order"(id) on delete cascade,
  flavor_id text not null,
  size_id text not null,
  qty integer not null,
  unit_price numeric(10,2) not null
);

create index order_customer_id_idx on "order"(customer_id);
create index order_created_at_idx on "order"(created_at);
create index order_item_order_id_idx on order_item(order_id);
```

- `id` do pedido continua no formato `P-104` etc.: gerado no servidor como `'P-' || nextval('order_number_seq')`, seguindo a numeração onde o mock atual parava (`P-101`, `P-102`, `P-103`). Usar `sequence` (em vez de `count(*) + 101`) evita colisão de PK se dois pedidos forem criados ao mesmo tempo.
- `order_item` guarda `unit_price` como snapshot: preços vêm de `flavorById`/`sizeById` em `src/lib/data.ts` (que continuam sendo a fonte fixa de sabores/tamanhos/preços — nenhuma tabela de produtos é criada).
- Sem soft delete: pedidos não são removidos, só avançam de status.

## 2. API

Todas as rotas novas seguem o padrão já existente: `auth.api.getSession` no servidor, `pool.query` direto, sem ORM.

### Cliente (usuário `role = "customer"`, autenticado)

- `POST /api/orders` — body `{ endCustomerName: string, items: { flavorId, sizeId, qty }[] }`. Calcula `total` e `unit_price` no servidor a partir de `sizeById` (nunca confia em preço vindo do client). Insere em `"order"` + `order_item` numa transação. Requer `approvalStatus === "approved"` (mesma regra do gate de `page.tsx`) — senão 403.
- `GET /api/orders` — pedidos do `customer_id = session.user.id`, mais recentes primeiro, com items agregados (join + `json_agg` ou segunda query).
- `PATCH /api/orders/[id]/advance` — avança pro próximo status do `statusFlow` (mesma lógica de `advanceStatus` que hoje é client-side). 403 se o pedido não pertence ao usuário (a menos que seja admin).

### Admin (`role = "admin"`)

- `GET /api/admin/orders` — todos os pedidos, join com `user` para trazer `companyName`. Suporta `?status=novo|preparo|pronto|entregue` opcional.
- `PATCH /api/admin/orders/[id]/status` — seta um status explícito (não só avança um passo — admin pode corrigir pra qualquer status do enum).
- `GET /api/admin/sales-summary?days=7|30|90` (default 30) — uma query de agregação que devolve:
  - `totalRevenue`, `orderCount`, `avgTicket` (revenue/orderCount, 0 se não houver pedidos)
  - `revenueByDay`: `{ date, revenue }[]` (soma de `total` por dia, incluindo dias sem pedido como 0, para o gráfico não ter buracos)
  - `topFlavors`: `{ flavorId, qty }[]` (soma de `order_item.qty` agrupado por `flavor_id`, top 5, nome resolvido no client via `flavorById`)
  - `statusBreakdown`: `{ status, count }[]` — contagem de pedidos criados dentro do período, agrupados pelo status atual de cada um (`novo`/`preparo`/`pronto`/`entregue`)
- `GET /api/admin/users` — substitui `GET /api/admin/pending-users`: retorna todos os usuários com `role = 'customer'` (não lista outros admins), incluindo `approvalStatus`, ordenados por `createdAt desc`. O arquivo de rota antigo (`src/app/api/admin/pending-users/route.ts`) é removido.
- `POST /api/admin/users/[id]/approve` e `/reject` — continuam exatamente como hoje (já aceitam qualquer status atual, não só pending).

## 3. Página `/admin`

`src/app/admin/page.tsx` ganha uma navegação por abas (componente novo `AdminTabBar`, mesmo espírito do `TabBar` do cliente mas no topo, não fixo no rodapé) entre 3 seções, mostrada só depois do gate de sessão/role que já existe hoje (login → access denied → dashboard):

```
AdminDashboard
├── AdminTabBar (Vendas | Pedidos | Cadastros)
├── tab === "vendas"    → SalesDashboard
├── tab === "pedidos"   → AdminOrdersPanel
└── tab === "cadastros" → ApprovalsPanel (era o AdminDashboard atual, renomeado)
```

O container do admin deixa de ser `max-w-md` (layout de celular) e passa a ser mais largo (`max-w-5xl`), já que tabela de pedidos e gráficos precisam de espaço horizontal. Isso não afeta `src/app/page.tsx` (painel do cliente continua mobile-first, sem mudança de layout).

### `SalesDashboard`

- Seletor de período: 3 botões (7 / 30 / 90 dias), default 30, re-busca `/api/admin/sales-summary` ao trocar.
- 3 cards de KPI no topo: Faturamento, Pedidos, Ticket médio.
- Gráfico de faturamento por dia (linha ou barra) usando `recharts` — biblioteca nova, adicionada às dependências (não havia nenhuma lib de gráfico no projeto).
- Ranking dos sabores mais vendidos (barra horizontal ou lista ordenada simples com barra de progresso).

### `AdminOrdersPanel`

- Busca `/api/admin/orders` ao montar; filtro por status (abas/select simples, reaproveitando `statusMeta`).
- Lista/tabela: id do pedido, empresa (`companyName` do join), nome do cliente final, itens (resumo), total, badge de status (`statusMeta`), horário, botão "avançar" (chama `PATCH /api/admin/orders/[id]/status` com o próximo status do `statusFlow` — mesma UX de "Marcar como X" do `OrderCard` atual, reaproveitando o componente se o layout permitir, ou uma versão adaptada).

### `ApprovalsPanel`

- Busca `/api/admin/users` (todos, não só pendentes).
- Cada card mostra os dados que já mostra hoje (`PendingUserCard`) + um badge de status (Pendente/Aprovado/Rejeitado, cores consistentes com `statusMeta` do domínio de pedidos — amarelo/verde/vermelho).
- Botões Aprovar/Rejeitar sempre visíveis, exceto o que corresponde ao status atual (ex: se já aprovado, some o botão "Aprovar", mantém "Rejeitar" pra poder revogar). Isso substitui o comportamento anterior de remover o item da lista ao decidir — agora o item fica, só atualiza o badge.

## 4. Painel do cliente (`src/app/page.tsx`)

- `orders` deixa de nascer de `initialOrders`: um `useEffect` busca `GET /api/orders` ao montar (com loading state simples, mesmo padrão do `AdminDashboard` atual).
- `handleConfirm` deixa de fazer `setOrders` local: chama `POST /api/orders`, e ao suceder adiciona o pedido retornado pelo servidor à lista local (ou re-busca `GET /api/orders`).
- `advanceStatus` chama `PATCH /api/orders/[id]/advance` e atualiza o item local com a resposta.
- `nextOrderNumber` local é removido — a numeração passa a ser decidida no servidor.
- `initialOrders` e o array mock em `src/lib/data.ts` são removidos (os tipos `Order`/`OrderItem`/`OrderStatus`, `statusFlow`, `statusMeta`, `orderTotal` continuam, só o array de exemplo sai).

## Tratamento de erros

- `POST /api/orders` com usuário não aprovado → 403, client não deveria nem conseguir chegar no carrinho (gate já bloqueia antes), mas a rota valida de qualquer forma por segurança.
- `PATCH /api/orders/[id]/advance` ou `/api/admin/orders/[id]/status` em pedido já `entregue` → 400 (não há próximo status).
- Falha ao buscar `/api/orders` ou `/api/admin/orders` → mensagem de erro inline simples (mesmo padrão textual já usado em "Carregando...", trocando por "Não foi possível carregar os pedidos.").
- `sales-summary` sem nenhum pedido no período → todos os campos zerados/vazios, sem erro (`revenueByDay` ainda lista os dias com `revenue: 0`).

## Testando

Sem suite automatizada (mantendo o padrão do projeto). Validação manual:

1. Rodar a migração (`psql $DATABASE_URL -f migrations/0001_orders.sql`).
2. Criar um pedido como cliente aprovado em `/` → aparece em `GET /api/orders` (recarregar a página mantém o pedido).
3. Avançar o status do pedido como cliente → reflete no admin (`Pedidos`) sem precisar recarregar dois lados manualmente (basta re-fetch).
4. Criar pedidos com 2 clientes diferentes → aba `Pedidos` do admin mostra os dois, com nome da empresa correta.
5. Aba `Vendas`: trocar entre 7/30/90 dias e confirmar que os números e o gráfico mudam coerentemente com os pedidos criados.
6. Aba `Cadastros`: cadastro novo aparece com badge "Pendente"; aprovar → badge muda pra "Aprovado" e some o botão Aprovar; esse cliente ganha acesso ao painel de pedidos em `/`.
7. Rejeitar um cadastro → badge "Rejeitado", cliente correspondente vê a tela "cadastro não aprovado" em `/`.
8. `curl` em `/api/admin/orders` sem sessão admin → 403.

## Fora de escopo

- Gestão de produtos/sabores via admin — `data.ts` continua sendo a fonte fixa de sabores, tamanhos e preços.
- Paginação da lista de pedidos do admin (escala pequena por agora; se crescer, é um ajuste incremental na query).
- Exportação (CSV/PDF) de relatórios de vendas.
- Atualização em tempo real (websockets/polling automático) — cada aba busca dados ao montar/trocar filtro, sem live-refresh.
- Múltiplas contas admin geridas por UI (segue exigindo `scripts/create-admin.ts` ou `UPDATE` manual).
- Validação completa de CPF/CNPJ, busca de CEP, notificação por email — já fora de escopo na spec anterior, continuam fora.
