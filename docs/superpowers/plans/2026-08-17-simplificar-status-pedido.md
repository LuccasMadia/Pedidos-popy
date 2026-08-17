# Simplify Order Status to Pendente/Produção — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce the order status model from 4 values (`novo/preparo/pronto/entregue`) to 2 (`pendente`/`producao`, labeled "Pendente"/"Enviado para produção"), and remove the delivery-confirmation feature entirely — that responsibility moves to a separate application.

**Architecture:** A migration backfills existing rows and tightens the `"order".status` check constraint to the 2 new values. `src/lib/data.ts` and `globals.css` shrink to 2 status entries reusing existing brand colors (orange/green). `deliverOrder`, its route, and its modal are deleted outright — no replacement, no flag, no dead code left behind.

**Tech Stack:** Next.js App Router route handlers, `pg` (raw SQL via `src/lib/db.ts`'s `pool`), Tailwind v4. No new dependencies.

**Testing note:** This project has no automated test runner. Every task ends in a manual verification step (curl and/or browser), matching the existing convention.

## Global Constraints

- No ORM — every query goes through `pool.query`/`pool.connect()`.
- The `"order".status` check constraint is named `order_status_check` (confirmed via `pg_constraint` against the dev DB) — the migration must drop it by that exact name before adding the replacement.
- The old constraint must be dropped **before** the backfill runs (not after) — the old constraint rejects the new `pendente`/`producao` values, so writing them while it's still active fails. The new, tightened constraint is only added back once every row already holds a valid new value.
- `pendente` reuses `--brand-primary` (orange, `#f2711c`); `producao` reuses `--brand-accent` (green, `#8bc53f`) — no new color values introduced.
- No delivery-confirmation functionality remains in this app after this plan: `deliverOrder`, `PATCH /api/admin/orders/[id]/deliver`, and `AdminDeliverModal` are deleted, not deprecated or hidden behind a flag.

---

## Task 1: Migration — backfill and tighten the status constraint

**Files:**
- Create: `migrations/0003_simplify_order_status.sql`

**Interfaces:**
- Produces: `"order".status` now constrained to `('pendente', 'producao')` with default `'pendente'` — every later task depends on this.

- [ ] **Step 1: Write the migration**

`migrations/0003_simplify_order_status.sql`:

```sql
alter table "order" drop constraint order_status_check;

update "order" set status = 'pendente' where status = 'novo';
update "order" set status = 'producao' where status in ('preparo', 'pronto', 'entregue');

alter table "order" alter column status set default 'pendente';
alter table "order" add constraint order_status_check check (status in ('pendente', 'producao'));
```

- [ ] **Step 2: Run the migration**

Run: `npx tsx --env-file=.env.local scripts/run-sql.ts migrations/0003_simplify_order_status.sql`
Expected: `Applied migrations/0003_simplify_order_status.sql`, no errors.

- [ ] **Step 3: Verify the data and constraint**

Create a temp file `scratch-check.sql` (not committed — delete it after this step):
```sql
select distinct status from "order";
```
Run: `npx tsx --env-file=.env.local scripts/run-sql.ts scratch-check.sql`
Expected: only `pendente` and/or `producao` rows printed — never `novo`, `preparo`, `pronto`, or `entregue`.

Run: `rm scratch-check.sql`

- [ ] **Step 4: Commit**

```bash
git add migrations/0003_simplify_order_status.sql
git commit -m "feat: simplify order status to pendente/producao"
```

---

## Task 2: Status types, colors, and data layer

**Files:**
- Modify: `src/lib/data.ts`
- Modify: `src/app/globals.css`
- Modify: `src/lib/orders.ts`
- Delete: `src/app/api/admin/orders/[id]/deliver/route.ts`
- Delete: `src/components/admin/AdminDeliverModal.tsx`
- Modify: `src/components/admin/AdminOrdersPanel.tsx`

**Interfaces:**
- Consumes: the migrated schema from Task 1.
- Produces: `OrderStatus = "pendente" | "producao"`, `statusFlow`, `statusMeta` (2 entries) — consumed by Task 3 and every existing status-badge render site.
- Removes: `deliverOrder` (from `src/lib/orders.ts`), the `deliver` route, `AdminDeliverModal` — no other file references any of these after this task (verify via grep in Step 6).

This task touches every file that hardcodes the old 4 status literals or wires up delivery confirmation. Read each file's current content with the Read tool before editing — this is a large coordinated change and the exact current line numbers matter.

- [ ] **Step 1: Update `src/lib/data.ts`**

Replace:
```ts
export type OrderStatus = "novo" | "preparo" | "pronto" | "entregue";
```
with:
```ts
export type OrderStatus = "pendente" | "producao";
```

Replace:
```ts
export const statusFlow: OrderStatus[] = ["novo", "preparo", "pronto", "entregue"];

export const statusMeta: Record<OrderStatus, { label: string; color: string }> = {
  novo: { label: "Novo", color: "var(--status-novo)" },
  preparo: { label: "Em preparo", color: "var(--status-preparo)" },
  pronto: { label: "Pronto", color: "var(--status-pronto)" },
  entregue: { label: "Entregue", color: "var(--status-entregue)" },
};
```
with:
```ts
export const statusFlow: OrderStatus[] = ["pendente", "producao"];

export const statusMeta: Record<OrderStatus, { label: string; color: string }> = {
  pendente: { label: "Pendente", color: "var(--status-pendente)" },
  producao: { label: "Enviado para produção", color: "var(--status-producao)" },
};
```

- [ ] **Step 2: Update `src/app/globals.css`**

Replace:
```css
  --status-novo: #3b82f6;
  --status-preparo: #f2711c;
  --status-pronto: #8bc53f;
  --status-entregue: #8c8296;
```
with:
```css
  --status-pendente: var(--brand-primary);
  --status-producao: var(--brand-accent);
```

Replace:
```css
  --color-status-novo: var(--status-novo);
  --color-status-preparo: var(--status-preparo);
  --color-status-pronto: var(--status-pronto);
  --color-status-entregue: var(--status-entregue);
```
with:
```css
  --color-status-pendente: var(--status-pendente);
  --color-status-producao: var(--status-producao);
```

- [ ] **Step 3: Update `src/lib/orders.ts`**

Replace the `'novo'` literal in `createOrder`'s INSERT (the line `'P-' || nextval('order_number_seq')::text, $1, $2, 'novo', $3, $4, $5, $6, $7, $8, $9, $10`) with `'pendente'` in the same position:
```ts
         'P-' || nextval('order_number_seq')::text, $1, $2, 'pendente', $3, $4, $5, $6, $7, $8, $9, $10
```

In `aggregatePendingProduction`, replace:
```ts
    `select id, source from "order" where status = 'novo'`,
```
with:
```ts
    `select id, source from "order" where status = 'pendente'`,
```

In `commitProductionBatch`, replace:
```ts
      await client.query(`update "order" set status = 'preparo', updated_at = now() where id = any($1::text[])`, [orderIds]);
```
with:
```ts
      await client.query(`update "order" set status = 'producao', updated_at = now() where id = any($1::text[])`, [orderIds]);
```

Delete the entire `deliverOrder` function (from `export async function deliverOrder(` through its closing `}` — the last function in the file, right after `commitProductionBatch`).

- [ ] **Step 4: Delete the deliver route and modal**

Run: `rm -rf "src/app/api/admin/orders/[id]/deliver"`
Run: `rm src/components/admin/AdminDeliverModal.tsx`

- [ ] **Step 5: Update `AdminOrdersPanel.tsx`**

Remove the import:
```ts
import { AdminDeliverModal } from "@/components/admin/AdminDeliverModal";
```

Replace the `filters` array:
```ts
const filters: { id: OrderStatus | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "novo", label: "Novo" },
  { id: "preparo", label: "Em preparo" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
];
```
with:
```ts
const filters: { id: OrderStatus | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "pendente", label: "Pendente" },
  { id: "producao", label: "Enviado para produção" },
];
```

Remove the `deliveringOrder` state:
```ts
const [deliveringOrder, setDeliveringOrder] = useState<AdminOrder | null>(null);
```

Remove the `handleStatusChange` function entirely:
```ts
const handleStatusChange = (order: AdminOrder, next: OrderStatus) => {
  if (next === "entregue") {
    setDeliveringOrder(order);
    return;
  }
  updateStatus(order.id, next);
};
```

Change the `<select>`'s `onChange` back to calling `updateStatus` directly:
```tsx
onChange={(event) => updateStatus(order.id, event.target.value as OrderStatus)}
```

Remove the modal render block at the end of the component:
```tsx
{deliveringOrder && (
  <AdminDeliverModal
    order={deliveringOrder}
    onClose={() => setDeliveringOrder(null)}
    onDelivered={() => {
      setDeliveringOrder(null);
      load(filter);
    }}
  />
)}
```

- [ ] **Step 6: Type-check and confirm no dangling references**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `grep -rn "deliverOrder\|AdminDeliverModal\|'novo'\|\"novo\"\|'preparo'\|\"preparo\"\|'pronto'\|\"pronto\"\|'entregue'\|\"entregue\"" src --include="*.ts*"`
Expected: zero matches (the customer-facing `Tab` type's `"novo"` in `page.tsx`/`TabBar.tsx` is a *different* concept — the "Novo pedido" screen tab, not an order status — confirm any matches you see are only those, not order-status literals; if grep finds any, that's a real leftover to fix before moving on).

- [ ] **Step 7: Verify via curl**

You need an admin session (reuse or create one via `scripts/create-admin.ts`) and at least one order.

```bash
curl -s -c admin-cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<password>"}'

curl -s -b admin-cookies.txt http://localhost:3000/api/admin/orders
```
Expected: every order's `"status"` is `"pendente"` or `"producao"`.

```bash
curl -s -o /dev/null -w "%{http_code}" -X PATCH http://localhost:3000/api/admin/orders/P-101/deliver
```
Expected: `404` (route deleted).

```bash
curl -s -b admin-cookies.txt http://localhost:3000/api/admin/production
```
Expected: `200` with a report aggregating whatever's currently `pendente` (unchanged behavior, just reading the renamed status).

Run: `rm -f admin-cookies.txt`

- [ ] **Step 8: Commit**

```bash
git add src/lib/data.ts src/app/globals.css src/lib/orders.ts src/components/admin/AdminOrdersPanel.tsx
git rm -r "src/app/api/admin/orders/[id]/deliver" src/components/admin/AdminDeliverModal.tsx
git commit -m "feat: simplify order status to pendente/producao, remove delivery confirmation"
```

---

## Task 3: Customer-facing display adjustments

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/OrderCard.tsx`

**Interfaces:**
- Consumes: `statusMeta`, `OrderStatus` from `src/lib/data.ts` (Task 2).

- [ ] **Step 1: Update the "Pedidos" tab badge count in `page.tsx`**

Read the current file first — this line sits inside a `useMemo`. Replace:
```ts
  const pendingCount = useMemo(
    () => (orders ?? []).filter((order) => order.status !== "entregue").length,
    [orders],
  );
```
with:
```ts
  const pendingCount = useMemo(
    () => (orders ?? []).filter((order) => order.status === "pendente").length,
    [orders],
  );
```

- [ ] **Step 2: Simplify the status icon in `OrderCard.tsx`**

Replace:
```tsx
          {order.status === "preparo" && <ClockIcon className="h-3.5 w-3.5" />}
          {(order.status === "pronto" || order.status === "entregue") && (
            <CheckIcon className="h-3.5 w-3.5" />
          )}
```
with:
```tsx
          {order.status === "pendente" && <ClockIcon className="h-3.5 w-3.5" />}
          {order.status === "producao" && <CheckIcon className="h-3.5 w-3.5" />}
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`, log in as an approved customer at `/`.

1. The "Pedidos" tab badge count matches the number of `pendente` orders only (not the total minus delivered — place a new order and confirm the badge increments; move that same order to `producao` via the admin, reload, and confirm the badge decrements).
2. A `pendente` order's card shows a clock icon next to the orange "Pendente" badge.
3. A `producao` order's card shows a check icon next to the green "Enviado para produção" badge.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx src/components/OrderCard.tsx
git commit -m "feat: update customer-facing status display for pendente/producao"
```

---

## Task 4: End-to-end pass

**Files:** none (verification only).

- [ ] **Step 1: Full manual run-through**

Run: `npm run dev`. With a fresh browser session:

1. Log in as an approved customer at `/`, place an order → shows "Pendente" (orange, clock icon) in the "Pedidos" tab, and the tab badge count includes it.
2. Log in at `/admin` → "Pedidos" tab shows the order with a status `<select>` offering only "Pendente" / "Enviado para produção" — no modal opens no matter which one is picked.
3. Click "Gerar produção do dia" → preview shows the order's items; confirm → order moves to "Enviado para produção" (green).
4. Back on `/` as the customer → the same order now shows the green badge and check icon; the "Pedidos" tab badge count no longer includes it.
5. In the admin, manually switch an order's status back to "Pendente" via the `<select>` → updates immediately, no modal, badge count on the customer side goes back up on next load.
6. `curl -s -o /dev/null -w "%{http_code}" -X PATCH http://localhost:3000/api/admin/orders/P-101/deliver` → `404`.
7. `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/admin/production` (no cookie) → `403`.

Expected: every step matches, no console errors in the browser dev tools during the whole run.

No commit needed for this task — it's verification only.
