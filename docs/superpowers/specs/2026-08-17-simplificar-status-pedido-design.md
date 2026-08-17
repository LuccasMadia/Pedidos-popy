# Simplificar status do pedido para Pendente / Enviado para produção

**Data:** 2026-08-17
**Status:** Aprovado, aguardando plano de implementação

## Contexto

Hoje o pedido tem 4 status (`novo → preparo → pronto → entregue`), com a etapa de entrega (`pronto`/`entregue`) sendo controlada dentro deste app — incluindo um modal de ajuste de quantidade na hora da entrega (`AdminDeliverModal`, `PATCH /api/admin/orders/[id]/deliver`), construído numa sessão anterior.

A operação real vai usar outra aplicação para organizar a entrega por rotas. Este app (Pedidos) só precisa saber se um pedido ainda não foi processado (`pendente`) ou se já foi mandado pra produção (`producao`) — tudo que vem depois disso (rota, entrega, ajuste de quantidade na porta) sai completamente do escopo deste sistema.

## Objetivo

1. Reduzir `OrderStatus` para 2 valores: `pendente` (laranja) e `producao` — rotulado "Enviado para produção" (verde).
2. Remover toda a funcionalidade de confirmação/ajuste de entrega deste app (`AdminDeliverModal`, rota `deliver`, função `deliverOrder`).
3. Migrar os dados existentes: pedidos que já passaram da etapa "novo" continuam representados como já enviados para produção.

## 1. Migração de banco

Nova migração `migrations/0003_simplify_order_status.sql`. A constraint atual chama-se `order_status_check` (confirmado via `pg_constraint` no banco de dev).

```sql
alter table "order" drop constraint order_status_check;

update "order" set status = 'pendente' where status = 'novo';
update "order" set status = 'producao' where status in ('preparo', 'pronto', 'entregue');

alter table "order" alter column status set default 'pendente';
alter table "order" add constraint order_status_check check (status in ('pendente', 'producao'));
```

- Ordem importa: a constraint antiga é derrubada **antes** do backfill (não depois) — ela rejeita os valores novos (`pendente`/`producao`), então gravá-los enquanto ela ainda está ativa falha. A constraint nova e mais restrita só entra depois que toda linha já está com um valor válido.
- Pedidos que hoje estão em `preparo`, `pronto` ou `entregue` já passaram da etapa "pendente" — viram `producao` porque semanticamente já foram (ou já estão além de) enviados pra produção. Não há mais como diferenciar "pronto"/"entregue" depois dessa migração — é uma perda de granularidade histórica aceita conscientemente (o dado real de entrega vai morar na outra aplicação).

## 2. Tipos e cores (`src/lib/data.ts`, `src/app/globals.css`)

```ts
export type OrderStatus = "pendente" | "producao";

export const statusFlow: OrderStatus[] = ["pendente", "producao"];

export const statusMeta: Record<OrderStatus, { label: string; color: string }> = {
  pendente: { label: "Pendente", color: "var(--status-pendente)" },
  producao: { label: "Enviado para produção", color: "var(--status-producao)" },
};
```

`globals.css`: os 4 tokens `--status-novo/preparo/pronto/entregue` (e seus `--color-status-*` em `@theme inline`) são substituídos por 2, reaproveitando cores de marca já existentes (sem inventar cor nova):

```css
--status-pendente: var(--brand-primary); /* laranja, #f2711c */
--status-producao: var(--brand-accent);  /* verde, #8bc53f */
```

## 3. Camada de dados (`src/lib/orders.ts`)

- `createOrder`: o literal `'novo'` no INSERT vira `'pendente'`.
- `aggregatePendingProduction` (usada pelo relatório de produção): `where status = 'novo'` vira `where status = 'pendente'`.
- `commitProductionBatch`: `set status = 'preparo'` vira `set status = 'producao'`.
- `deliverOrder` é removida por completo — nenhuma outra função a usa depois que a rota/modal saírem (item 4).

## 4. Remoção da confirmação de entrega

- Apaga `src/app/api/admin/orders/[id]/deliver/route.ts` (pasta `deliver` inteira).
- Apaga `src/components/admin/AdminDeliverModal.tsx`.
- `AdminOrdersPanel.tsx`:
  - Remove o import de `AdminDeliverModal`, o estado `deliveringOrder` e o bloco de renderização do modal.
  - Remove `handleStatusChange` (que interceptava `"entregue"`); o `<select>` volta a chamar `updateStatus` diretamente no `onChange`, como antes de a entrega existir.
  - `filters` passa a ter só `{ id: "todos" }`, `{ id: "pendente" }`, `{ id: "producao", label: "Enviado para produção" }`.

## 5. Ajustes de exibição

- `src/app/page.tsx`: `pendingCount` (contador da aba "Pedidos" do cliente) hoje é `orders.filter(o => o.status !== "entregue").length`. Vira `orders.filter(o => o.status === "pendente").length` — o badge passa a significar "quantos pedidos ainda não foram enviados pra produção", que é a informação que importa pro cliente agora.
- `src/components/OrderCard.tsx`: a lógica de ícone (`order.status === "preparo" ? Clock : (pronto/entregue) ? Check : nada`) vira `order.status === "pendente" ? Clock : Check` — só 2 casos, sem pedido "sem ícone".

## Tratamento de erros

- Nenhuma rota nova nesta spec — só remoção (`deliver`) e troca de literais. Erros existentes (`Status inválido`, `Pedido não encontrado`) continuam vindo de `PATCH /api/admin/orders/[id]/status`, que já valida contra `statusFlow` (agora com 2 valores, sem mudança de código nesse arquivo).
- Rodar a migração com pedidos concorrentes sendo criados no meio do caminho não é um risco novo: o `update` de backfill roda uma vez, pedidos criados depois da migração já nascem com o novo `default 'pendente'`.

## Testando

Sem suite automatizada (padrão do projeto). Validação manual:

1. Rodar a migração; conferir que nenhum pedido antigo ficou com status fora de `('pendente', 'producao')` (`select distinct status from "order"`).
2. Criar um pedido novo (site ou manual) → nasce `pendente`, badge laranja.
3. "Gerar produção do dia" → pedido move pra `producao`, badge verde, label "Enviado para produção".
4. No admin, trocar o status pelo `<select>` direto (sem passar pelo relatório) → funciona sem abrir nenhum modal (o modal de entrega não existe mais).
5. `curl -X PATCH .../api/admin/orders/<id>/deliver` → 404 (rota removida).
6. Painel do cliente: badge da aba Pedidos conta só os `pendente`; pedido em `producao` mostra ícone de check.

## Fora de escopo

- Campo de rota no pedido, tela de gestão de rotas — fica pra depois (ou pra outra aplicação).
- Qualquer confirmação de entrega, ajuste de quantidade na porta, ou rastreamento pós-produção — sai deste app.
- Migração de dados históricos de "quem foi realmente entregue" para outro sistema — não é responsabilidade desta spec.
