# Produção diária em lote, endereço de entrega e origem do pedido

**Data:** 2026-08-17
**Status:** Aprovado, aguardando plano de implementação

## Contexto

Hoje cada pedido tem um status (`novo → preparo → pronto → entregue`) avançado manualmente, pedido a pedido, tanto pelo cliente (`OrderCard`, botão "Marcar como X") quanto pelo admin (`AdminOrdersPanel`, select de status). Isso não reflete a operação real: a produção é feita **uma vez por dia, em lote**, com base num relatório tirado de manhã — não pedido a pedido.

Além disso faltam dois controles:

- **Onde entregar** cada pedido: hoje só existe `end_customer_name` (nome do cliente final), sem endereço. O cadastro da empresa (`"user"`) já tem endereço completo (CEP, rua, número, bairro, cidade, estado), mas o pedido pode ser entregue em outro lugar.
- **Origem do pedido**: além dos pedidos que a própria empresa cliente faz pelo app, o admin às vezes lança um pedido do zero em nome de uma empresa (pedido recebido por telefone, por exemplo). Também acontece de o entregador ajustar a quantidade na hora da entrega (empresa pediu 10, quer 15 — por isso a produção sempre sai com uma folga); esse ajuste precisa ficar registrado no pedido final.

## Objetivo

1. Pedido ganha endereço de entrega próprio (mesma estrutura do cadastro da empresa), pré-preenchido mas editável.
2. Pedido ganha origem (`site` | `manual`); admin ganha uma tela para lançar pedido em nome de uma empresa cadastrada.
3. Status "Em preparo" deixa de ser avançado pedido a pedido: um botão único no admin gera o relatório de produção do dia (quantidade por sabor/tamanho, mais contagem por origem) e move todos os pedidos `novo` para `preparo` de uma vez.
4. Confirmar entrega (`entregue`) permite ajustar a quantidade dos itens antes de fechar, recalculando o total.
5. Cliente deixa de poder avançar o próprio pedido — vira status só leitura.

## 1. Modelo de dados

Nova migração `migrations/0002_order_delivery_source.sql`, aplicada manualmente como a anterior (`psql $DATABASE_URL -f migrations/0002_order_delivery_source.sql`):

```sql
alter table "order"
  add column source text not null default 'site' check (source in ('site', 'manual')),
  add column delivery_zip_code text not null default '',
  add column delivery_street text not null default '',
  add column delivery_number text not null default '',
  add column delivery_neighborhood text not null default '',
  add column delivery_city text not null default '',
  add column delivery_state text not null default '';
```

- `default ''` só existe para não quebrar linhas já existentes na migração; a partir da migração, toda criação de pedido (site ou manual) sempre envia os campos reais — não há fluxo de app que insira `''` de propósito.
- Sem tabela nova: os campos de entrega vivem direto em `"order"`, mesmo padrão de `end_customer_name`.

## 2. Endereço de entrega

- `Order` (`src/lib/data.ts`) ganha `deliveryAddress: { zipCode, street, number, neighborhood, city, state }`.
- **Cliente** (`CartSheet.tsx`): novo bloco de campos de endereço abaixo de "Nome do cliente", pré-preenchido com `session.user.zipCode/street/number/neighborhood/city/state` (esses campos já vêm na sessão do better-auth, são `additionalFields` do `user` — não precisa de fetch extra), editável antes de confirmar.
- **Admin** (novo formulário de pedido manual, item 4): pré-preenchido com o endereço da empresa escolhida (retornado por `GET /api/admin/users`), também editável.
- `createOrder()` (`src/lib/orders.ts`) passa a receber `delivery: { zipCode, street, number, neighborhood, city, state }` e gravar nas novas colunas. `POST /api/orders` e o novo `POST /api/admin/orders` validam que nenhum campo vem vazio (mesmo padrão de validação de `endCustomerName` hoje).

## 3. Origem do pedido

- `source` é decidido **sempre no servidor**, nunca aceito do client:
  - `POST /api/orders` (pedido feito pela própria empresa) → `source = 'site'`.
  - `POST /api/admin/orders` (novo, pedido lançado pelo admin) → `source = 'manual'`.
- `Order`/`AdminOrder` ganham o campo `source`. `AdminOrdersPanel` mostra um badge pequeno "Site" / "Manual" ao lado do status de cada pedido.

## 4. Pedido manual pelo admin

- Novo botão "Novo pedido" na aba Pedidos do admin, abre um formulário (`AdminNewOrderForm`, componente novo) com:
  1. Select de empresa — busca `GET /api/admin/users`, filtra só `approvalStatus === 'approved'` (mesma regra de quem pode pedir hoje).
  2. Ao escolher a empresa, pré-preenche o endereço de entrega com o dela (editável).
  3. Nome do cliente final (texto livre, igual ao fluxo do cliente).
  4. Seletor de sabores/tamanhos/quantidade — reaproveita `FlavorRow`/`flavors` do mesmo jeito que `NewOrderView`.
- `POST /api/admin/orders` (novo): body `{ customerId, endCustomerName, items, delivery }`. Confirma que `customerId` existe, é `role = 'customer'` e `approvalStatus === 'approved'` (senão 400). Chama `createOrder({ ..., source: 'manual' })`. Requer admin (`requireAdmin`).

## 5. Produção diária (relatório + transição em lote)

Dois endpoints novos, ambos admin-only:

- `GET /api/admin/production` — **só leitura**. Agrega `order_item.qty` por `flavor_id` + `size_id` de todos os pedidos com `status = 'novo'` (qualquer data). Retorna também `totalOrders`, `totalUnits` e contagem por `source` (`{ source: 'site' | 'manual', orders: number }[]`). Serve de prévia antes de confirmar.
- `POST /api/admin/production` — **confirma**. Numa transação: recalcula a mesma agregação (não reaproveita a prévia, evita corrida se um pedido novo chegou nesse meio-tempo) a partir dos pedidos `novo` no momento, faz `update "order" set status = 'preparo', updated_at = now() where status = 'novo'`, e devolve o relatório final (o que efetivamente entrou nessa leva).

UI (`AdminOrdersPanel` ou seção nova "Produção" dentro da aba Pedidos):

- Botão "Gerar produção do dia" chama `GET /api/admin/production` e mostra a prévia (tabela sabor/tamanho → quantidade, total de pedidos, quebra site/manual).
- Botão "Confirmar e mover para produção" dentro dessa prévia chama `POST /api/admin/production`; ao voltar, fecha a prévia e a lista de pedidos é re-buscada (os que estavam `novo` agora aparecem como `preparo`).
- Sem pedidos `novo`: prévia mostra "Nenhum pedido pendente de produção" e o botão de confirmar fica desabilitado.
- Fica só na tela — sem exportação/impressão dedicada (dá pra usar Ctrl+P do navegador se precisar imprimir).

## 6. Ajuste de quantidade na entrega

- `PATCH /api/admin/orders/[id]/deliver` (novo): body `{ items: { flavorId, sizeId, qty }[] }`. Mesma validação de item que `POST /api/orders` já usa. Numa transação: apaga as `order_item` do pedido, insere as novas, recalcula `total` (via `orderTotal`), seta `status = 'entregue'`, `updated_at = now()`. Sem restrição de status atual — segue a mesma liberdade que `PATCH /api/admin/orders/[id]/status` já tem hoje (admin pode setar qualquer status a qualquer momento).
- `AdminOrdersPanel`: ao escolher "Entregue" no select de status, em vez de disparar o PATCH de status direto, abre um editor inline com os itens atuais do pedido (reaproveita o padrão de +/- de quantidade do `CartSheet`), quantidade pode subir ou descer. Confirmar chama o novo endpoint. Escolher qualquer outro status continua chamando `PATCH /api/admin/orders/[id]/status` como hoje.

## 7. Remoção do auto-avanço do cliente

- `OrderCard.tsx`: remove o botão "Marcar como X" e a prop `onAdvance` — vira card só leitura (status, itens, total).
- `OrdersPanel.tsx`: remove a prop `onAdvance`.
- `src/app/page.tsx`: remove `advanceStatus` e a passagem da prop pro `OrdersPanel`.
- Remove `src/app/api/orders/[id]/advance/route.ts` e `advanceOrderStatus()`/`OrderForbiddenError`/`OrderTerminalStatusError` de `src/lib/orders.ts` — sem mais nenhum chamador (cliente não avança mais, admin usa os endpoints de status/entrega).

## Tratamento de erros

- `POST /api/admin/orders` com `customerId` inexistente ou não aprovado → 400 "Empresa inválida".
- `POST /api/orders` ou `POST /api/admin/orders` com algum campo de endereço vazio → 400 "Pedido inválido" (mesma mensagem genérica já usada pra itens/nome inválidos).
- `POST /api/admin/production` sem nenhum pedido `novo` no momento → 200 com relatório vazio (`totalOrders: 0`), não é erro.
- `PATCH /api/admin/orders/[id]/deliver` com pedido inexistente → 404 (mesmo padrão de `OrderNotFoundError`); itens inválidos → 400.
- Falha ao buscar `GET /api/admin/production` → mensagem inline "Não foi possível gerar o relatório."

## Testando

Sem suite automatizada (mantendo o padrão do projeto). Validação manual:

1. Rodar a migração (`psql $DATABASE_URL -f migrations/0002_order_delivery_source.sql`).
2. Criar um pedido como cliente aprovado → endereço vem pré-preenchido do cadastro, editável; pedido salvo com `source = 'site'` e endereço próprio.
3. Como admin, usar "Novo pedido" pra uma empresa aprovada → endereço pré-preenchido do cadastro dela; pedido salvo com `source = 'manual'`.
4. Aba Pedidos do admin mostra badge de origem (Site/Manual) em cada pedido criado nos passos 2 e 3.
5. Clicar "Gerar produção do dia": prévia mostra quantidade agregada por sabor/tamanho batendo com os pedidos `novo` criados, mais contagem 1 site / 1 manual. Confirmar → os dois pedidos viram `preparo`; lista re-busca e reflete.
6. Marcar um pedido como "Entregue": editor de itens abre com as quantidades atuais; aumentar uma quantidade e confirmar → pedido fica `entregue` com total recalculado.
7. Painel do cliente (`/`) não mostra mais botão de avançar status em nenhum pedido, só o badge do status atual.
8. `curl -X PATCH /api/orders/<id>/advance` → 404 (rota removida).
9. `curl -X POST /api/admin/production` sem sessão admin → 403.

## Fora de escopo

- Papel/permissão separada de "entregador" — usa o mesmo login admin de hoje pra confirmar entrega.
- Exportação/impressão dedicada (CSV/PDF) do relatório de produção.
- Notificação automática (push/email/WhatsApp) quando o pedido muda de status.
- Edição de endereço de um pedido já criado fora do fluxo de confirmação de entrega (só a quantidade dos itens pode mudar nesse momento, não o endereço).
- Busca de CEP automática nos formulários de endereço — segue fora de escopo, como já estava na spec de cadastro.
