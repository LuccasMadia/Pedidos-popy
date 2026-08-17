# Daily Batch Production, Delivery Address & Order Source — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace per-order "mark as in production" with a once-a-day batch action, add a delivery address to every order, tag each order with its origin (`site` vs `manual`), let the admin create a full order on behalf of a company, and let quantities be adjusted at the moment of delivery.

**Architecture:** Extends the existing `"order"` table (no new tables) with `source` and `delivery_*` columns. `src/lib/orders.ts` gains three functions (`getProductionPreview`, `commitProductionBatch`, `deliverOrder`) alongside the existing CRUD, all still raw `pg` queries, no ORM. Three new admin-only routes/components (manual order creation, production report, delivery confirmation) plug into the existing `AdminOrdersPanel`. The customer-facing advance-status flow is deleted outright — production and delivery become admin-driven, batch/one-shot actions instead of a per-order client toggle.

**Tech Stack:** Next.js App Router route handlers, `pg` (raw SQL via `src/lib/db.ts`'s `pool`), Tailwind v4. No new dependencies.

**Testing note:** This project has no automated test runner (no `jest`/`vitest` in `package.json`; every prior spec for this codebase chose manual validation). Every task below ends in a **manual verification step** (curl and/or browser walkthrough) instead of an automated test, matching the existing convention.

## Global Constraints

- No ORM — every query goes through `pool.query`/`pool.connect()` from `src/lib/db.ts`.
- `route.ts` handlers read the session via `auth.api.getSession({ headers: request.headers })`; admin routes go through `requireAdmin(request)` from `src/lib/require-admin.ts`.
- `pg` returns `numeric` columns as strings — always wrap in `Number(...)` before arithmetic or JSON output.
- `order.source` is decided **only on the server** (`'site'` for `POST /api/orders`, `'manual'` for `POST /api/admin/orders`) — never read from the request body.
- Every order — site or manual — requires a full delivery address (`zipCode`, `street`, `number`, `neighborhood`, `city`, `state`), all non-empty strings. No optional/partial address.
- `src/lib/data.ts` remains the single source of truth for flavors, sizes and prices; server always recomputes totals from it, never trusts a client-sent price.
- The production report (`getProductionPreview`/`commitProductionBatch`) always recomputes its aggregation from the live `status = 'novo'` rows at the moment it runs — a preview response is never reused as the input to the commit.
- Admin can still set any status directly via `PATCH /api/admin/orders/[id]/status` (`novo`/`preparo`/`pronto`), same as today — except `entregue`, which now only happens through the new `deliverOrder` flow (it recalculates items/total, a plain status flip can't do that).

---

## Task 1: Migration — `source` and delivery address columns

**Files:**
- Create: `migrations/0002_order_delivery_source.sql`

**Interfaces:**
- Produces: Postgres columns `"order".source`, `"order".delivery_zip_code`, `"order".delivery_street`, `"order".delivery_number`, `"order".delivery_neighborhood`, `"order".delivery_city`, `"order".delivery_state` — every later task depends on these existing.

- [ ] **Step 1: Write the migration**

`migrations/0002_order_delivery_source.sql`:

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

- [ ] **Step 2: Run the migration**

Run: `npx tsx --env-file=.env.local scripts/run-sql.ts migrations/0002_order_delivery_source.sql`
Expected: `Applied migrations/0002_order_delivery_source.sql`, no errors.

- [ ] **Step 3: Verify the schema manually**

Create a temp file `scratch-check.sql` (not committed — delete it after this step):
```sql
select column_name, data_type from information_schema.columns where table_name = 'order' order by ordinal_position;
```

Run: `npx tsx --env-file=.env.local scripts/run-sql.ts scratch-check.sql`
Expected: a printed table including the 7 new columns (`source`, `delivery_zip_code`, `delivery_street`, `delivery_number`, `delivery_neighborhood`, `delivery_city`, `delivery_state`), all `text`.

Run: `rm scratch-check.sql`

- [ ] **Step 4: Commit**

```bash
git add migrations/0002_order_delivery_source.sql
git commit -m "feat: add order source and delivery address columns"
```

---

## Task 2: Data layer — source & delivery address plumbing

**Files:**
- Modify: `src/lib/data.ts`
- Modify: `src/lib/orders.ts`

**Interfaces:**
- Consumes: columns from Task 1.
- Produces (consumed by every later task):
  - `type OrderSource = "site" | "manual"`
  - `interface DeliveryAddress { zipCode: string; street: string; number: string; neighborhood: string; city: string; state: string }`
  - `Order` gains `source: OrderSource` and `deliveryAddress: DeliveryAddress`
  - `createOrder(input)` now requires `source: OrderSource` and `delivery: DeliveryAddress` in its input
  - `AdminOrder` (already `Order & { companyName: string }`) automatically carries the two new fields too

- [ ] **Step 1: Extend the domain types**

Modify `src/lib/data.ts` — add right after `export type OrderStatus = "novo" | "preparo" | "pronto" | "entregue";`:

```ts
export type OrderSource = "site" | "manual";

export interface DeliveryAddress {
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}
```

Modify the `Order` interface (add `source` and `deliveryAddress`):

```ts
export interface Order {
  id: string;
  customer: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  source: OrderSource;
  deliveryAddress: DeliveryAddress;
}
```

- [ ] **Step 2: Extend `OrderRow` and `toOrder` in `src/lib/orders.ts`**

Replace the `OrderRow` interface:

```ts
interface OrderRow {
  id: string;
  end_customer_name: string;
  status: OrderStatus;
  total: string;
  created_at: Date;
  source: OrderSource;
  delivery_zip_code: string;
  delivery_street: string;
  delivery_number: string;
  delivery_neighborhood: string;
  delivery_city: string;
  delivery_state: string;
}
```

Add `OrderSource` and `DeliveryAddress` to the `@/lib/data` import at the top of the file:

```ts
import {
  orderTotal,
  sizeById,
  statusFlow,
  type DeliveryAddress,
  type FlavorId,
  type Order,
  type OrderItem,
  type OrderSource,
  type OrderStatus,
  type SizeId,
} from "@/lib/data";
```

Replace `toOrder`:

```ts
function toOrder(row: OrderRow, items: OrderItem[]): Order {
  return {
    id: row.id,
    customer: row.end_customer_name,
    items,
    total: Number(row.total),
    status: row.status,
    createdAt: formatOrderTimestamp(row.created_at),
    source: row.source,
    deliveryAddress: {
      zipCode: row.delivery_zip_code,
      street: row.delivery_street,
      number: row.delivery_number,
      neighborhood: row.delivery_neighborhood,
      city: row.delivery_city,
      state: row.delivery_state,
    },
  };
}
```

- [ ] **Step 3: Update `createOrder`**

Replace `createOrder` entirely:

```ts
export async function createOrder(input: {
  customerId: string;
  endCustomerName: string;
  items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[];
  source: OrderSource;
  delivery: DeliveryAddress;
}): Promise<Order> {
  const total = orderTotal(input.items);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<OrderRow>(
      `insert into "order" (
         id, customer_id, end_customer_name, status, total, source,
         delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state
       )
       values (
         'P-' || nextval('order_number_seq')::text, $1, $2, 'novo', $3, $4, $5, $6, $7, $8, $9, $10
       )
       returning id, end_customer_name, status, total, created_at, source,
                 delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state`,
      [
        input.customerId,
        input.endCustomerName,
        total,
        input.source,
        input.delivery.zipCode,
        input.delivery.street,
        input.delivery.number,
        input.delivery.neighborhood,
        input.delivery.city,
        input.delivery.state,
      ],
    );
    const order = rows[0];
    for (const item of input.items) {
      const price = sizeById(item.flavorId, item.sizeId).price;
      await client.query(
        `insert into order_item (order_id, flavor_id, size_id, qty, unit_price) values ($1, $2, $3, $4, $5)`,
        [order.id, item.flavorId, item.sizeId, item.qty, price],
      );
    }
    await client.query("COMMIT");
    return toOrder(order, input.items.map((item) => ({ flavorId: item.flavorId, sizeId: item.sizeId, qty: item.qty })));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
```

- [ ] **Step 4: Update `listOrdersForCustomer`, `listAllOrders`, `setOrderStatus` to select the new columns**

Replace `listOrdersForCustomer`:

```ts
export async function listOrdersForCustomer(customerId: string): Promise<Order[]> {
  const { rows } = await pool.query<OrderRow>(
    `select id, end_customer_name, status, total, created_at, source,
            delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state
     from "order" where customer_id = $1 order by created_at desc`,
    [customerId],
  );
  const itemsByOrder = await fetchItemsByOrderId(rows.map((row) => row.id));
  return rows.map((row) => toOrder(row, itemsByOrder.get(row.id) ?? []));
}
```

Replace `listAllOrders`:

```ts
export async function listAllOrders(status?: OrderStatus): Promise<AdminOrder[]> {
  const params: unknown[] = [];
  let whereClause = "";
  if (status) {
    params.push(status);
    whereClause = "where o.status = $1";
  }
  const { rows } = await pool.query<OrderRow & { companyName: string }>(
    `select o.id, o.end_customer_name, o.status, o.total, o.created_at, o.source,
            o.delivery_zip_code, o.delivery_street, o.delivery_number, o.delivery_neighborhood, o.delivery_city, o.delivery_state,
            u."companyName"
     from "order" o
     join "user" u on u.id = o.customer_id
     ${whereClause}
     order by o.created_at desc`,
    params,
  );
  const itemsByOrder = await fetchItemsByOrderId(rows.map((row) => row.id));
  return rows.map((row) => ({ ...toOrder(row, itemsByOrder.get(row.id) ?? []), companyName: row.companyName }));
}
```

Replace `setOrderStatus`:

```ts
export async function setOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
  const { rows } = await pool.query<OrderRow>(
    `update "order" set status = $2, updated_at = now() where id = $1
     returning id, end_customer_name, status, total, created_at, source,
               delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state`,
    [orderId, status],
  );
  const row = rows[0];
  if (!row) throw new OrderNotFoundError();
  const itemsByOrder = await fetchItemsByOrderId([row.id]);
  return toOrder(row, itemsByOrder.get(row.id) ?? []);
}
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: errors only in `src/app/api/orders/route.ts` (its `createOrder(...)` call is now missing `source`/`delivery` — fixed in Task 3) and nowhere else. If any other file errors, fix it before moving on.

- [ ] **Step 6: Commit**

```bash
git add src/lib/data.ts src/lib/orders.ts
git commit -m "feat: add source and delivery address to the orders data layer"
```

---

## Task 3: Customer order creation with delivery address

**Files:**
- Create: `src/lib/order-validation.ts`
- Modify: `src/app/api/orders/route.ts`
- Modify: `src/components/CartSheet.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `createOrder` (Task 2); `session.user.zipCode/street/number/neighborhood/city/state` (already typed client-side via `inferAdditionalFields` in `src/lib/auth-client.ts`).
- Produces: `isValidOrderItem`, `isValidDeliveryAddress`, `trimDeliveryAddress` from `src/lib/order-validation.ts` — reused by Task 4's admin order route; `CartSheet`'s new `onConfirm: (customer: string, delivery: DeliveryAddress) => void` signature.

- [ ] **Step 1: Extract shared order validation**

`src/lib/order-validation.ts`:

```ts
import { flavorById, type DeliveryAddress, type FlavorId, type SizeId } from "@/lib/data";

export interface OrderItemInput {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

export function isValidOrderItem(item: unknown): item is OrderItemInput {
  if (typeof item !== "object" || item === null) return false;
  const { flavorId, sizeId, qty } = item as Record<string, unknown>;
  if (typeof flavorId !== "string" || !flavorById[flavorId as FlavorId]) return false;
  if (typeof sizeId !== "string" || !flavorById[flavorId as FlavorId].sizes.some((size) => size.id === sizeId)) {
    return false;
  }
  return typeof qty === "number" && qty > 0 && Number.isInteger(qty);
}

export function isValidDeliveryAddress(delivery: unknown): delivery is DeliveryAddress {
  if (typeof delivery !== "object" || delivery === null) return false;
  const { zipCode, street, number, neighborhood, city, state } = delivery as Record<string, unknown>;
  return [zipCode, street, number, neighborhood, city, state].every(
    (value) => typeof value === "string" && value.trim() !== "",
  );
}

export function trimDeliveryAddress(delivery: DeliveryAddress): DeliveryAddress {
  return {
    zipCode: delivery.zipCode.trim(),
    street: delivery.street.trim(),
    number: delivery.number.trim(),
    neighborhood: delivery.neighborhood.trim(),
    city: delivery.city.trim(),
    state: delivery.state.trim(),
  };
}
```

- [ ] **Step 2: Update `POST /api/orders`**

Replace `src/app/api/orders/route.ts` entirely:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { createOrder, listOrdersForCustomer } from "@/lib/orders";
import { isValidDeliveryAddress, isValidOrderItem, trimDeliveryAddress } from "@/lib/order-validation";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ message: "Não autenticado" }, { status: 401 });

  const orders = await listOrdersForCustomer(session.user.id);
  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ message: "Não autenticado" }, { status: 401 });
  if (session.user.role !== "admin" && session.user.approvalStatus !== "approved") {
    return NextResponse.json({ message: "Cadastro não aprovado" }, { status: 403 });
  }

  const body = await request.json();
  const endCustomerName = typeof body.endCustomerName === "string" ? body.endCustomerName.trim() : "";
  const items = Array.isArray(body.items) ? body.items : [];
  const delivery = body.delivery;

  if (endCustomerName === "" || items.length === 0 || !items.every(isValidOrderItem) || !isValidDeliveryAddress(delivery)) {
    return NextResponse.json({ message: "Pedido inválido" }, { status: 400 });
  }

  const order = await createOrder({
    customerId: session.user.id,
    endCustomerName,
    items,
    source: "site",
    delivery: trimDeliveryAddress(delivery),
  });
  return NextResponse.json({ order }, { status: 201 });
}
```

- [ ] **Step 3: Add delivery address fields to `CartSheet`**

Modify `src/components/CartSheet.tsx`:

Update the import line to bring in `DeliveryAddress`:

```ts
import { flavorById, sizeById, type DeliveryAddress, type FlavorId, type SizeId } from "@/lib/data";
```

Replace the props interface and function signature:

```ts
interface CartSheetProps {
  cart: Cart;
  total: number;
  error: string | null;
  initialAddress: DeliveryAddress;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onRemove: (flavorId: FlavorId, sizeId: SizeId) => void;
  onClose: () => void;
  onConfirm: (customer: string, delivery: DeliveryAddress) => void;
}

export function CartSheet({
  cart,
  total,
  error,
  initialAddress,
  onIncrement,
  onDecrement,
  onRemove,
  onClose,
  onConfirm,
}: CartSheetProps) {
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState<DeliveryAddress>(initialAddress);
  const entries = cartEntries(cart);
  const canConfirm =
    entries.length > 0 &&
    customer.trim() !== "" &&
    Object.values(address).every((value) => value.trim() !== "");
```

Add a delivery address block right after the existing "Nome do cliente" block (the `<div className="mt-5 border-t ...">...</div>` that holds the `customer-name` input) and before the "Total" row:

```tsx
<div className="mt-4 border-t border-brand-dark/10 pt-4">
  <p className="text-xs font-semibold text-brand-ink">Endereço de entrega</p>
  <div className="mt-1.5 grid grid-cols-2 gap-2">
    <input
      value={address.zipCode}
      onChange={(event) => setAddress((current) => ({ ...current, zipCode: event.target.value }))}
      placeholder="CEP"
      className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
    <input
      value={address.number}
      onChange={(event) => setAddress((current) => ({ ...current, number: event.target.value }))}
      placeholder="Número"
      className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
    <input
      value={address.street}
      onChange={(event) => setAddress((current) => ({ ...current, street: event.target.value }))}
      placeholder="Rua"
      className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
    <input
      value={address.neighborhood}
      onChange={(event) => setAddress((current) => ({ ...current, neighborhood: event.target.value }))}
      placeholder="Bairro"
      className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
    <input
      value={address.city}
      onChange={(event) => setAddress((current) => ({ ...current, city: event.target.value }))}
      placeholder="Cidade"
      className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
    <input
      value={address.state}
      onChange={(event) => setAddress((current) => ({ ...current, state: event.target.value }))}
      placeholder="UF"
      className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
    />
  </div>
</div>
```

Update the confirm button's `onClick`:

```tsx
onClick={() => onConfirm(customer.trim(), address)}
```

- [ ] **Step 4: Wire `page.tsx`**

Modify `src/app/page.tsx`:

Add `DeliveryAddress` to the `@/lib/data` import:

```ts
import { sizeById, type DeliveryAddress, type FlavorId, type Order, type SizeId } from "@/lib/data";
```

Replace `handleConfirm`:

```ts
const handleConfirm = async (customer: string, delivery: DeliveryAddress) => {
  setConfirmError(null);
  const items = entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty }));
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endCustomerName: customer, items, delivery }),
    });
    if (!response.ok) {
      const body = await response.json();
      setConfirmError(body.message ?? "Não foi possível criar o pedido.");
      return;
    }
    const { order } = await response.json();
    setOrders((current) => [order, ...(current ?? [])]);
    setCart({});
    setCartOpen(false);
    setTab("pedidos");
  } catch {
    setConfirmError("Não foi possível criar o pedido. Verifique sua conexão.");
  }
};
```

Right before the component's final `return (`, build the pre-fill address from the session (this line only runs once `session` is guaranteed non-null by the earlier guard clauses):

```ts
const initialAddress: DeliveryAddress = {
  zipCode: session.user.zipCode,
  street: session.user.street,
  number: session.user.number,
  neighborhood: session.user.neighborhood,
  city: session.user.city,
  state: session.user.state,
};
```

Update the `CartSheet` usage to pass it:

```tsx
<CartSheet
  cart={cart}
  total={cartTotal}
  error={confirmError}
  initialAddress={initialAddress}
  onIncrement={increment}
  onDecrement={decrement}
  onRemove={remove}
  onClose={() => setCartOpen(false)}
  onConfirm={handleConfirm}
/>
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Verify in the browser**

Run: `npm run dev`, log in as an approved customer at `/`.

1. Open the cart, add an item, open "Finalizar pedido" sheet → the address fields are pre-filled with the company's own registered address (from signup).
2. Clear "Finalizar pedido" is disabled until name + every address field is non-empty (clear one field, confirm button greys out).
3. Edit the street field, type a customer name, confirm → order created; check the response includes `deliveryAddress` matching what you typed (open browser dev tools → Network tab → the `POST /api/orders` response).

- [ ] **Step 7: Verify via curl**

Run (reuse an approved customer's session cookie, same pattern as prior specs):
```bash
curl -s -c cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<approved-customer-email>","password":"<password>"}'

curl -s -b cookies.txt -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"endCustomerName":"Teste","items":[{"flavorId":"laranja","sizeId":"500","qty":1}],"delivery":{"zipCode":"","street":"Rua X","number":"10","neighborhood":"Centro","city":"Cidade","state":"UF"}}'
```
Expected: `400 { "message": "Pedido inválido" }` — empty `zipCode` is rejected.

Run: `rm -f cookies.txt`

- [ ] **Step 8: Commit**

```bash
git add src/lib/order-validation.ts src/app/api/orders/route.ts src/components/CartSheet.tsx src/app/page.tsx
git commit -m "feat: capture delivery address on customer orders"
```

---

## Task 4: Admin — manual order creation

**Files:**
- Modify: `src/app/api/admin/orders/route.ts`
- Create: `src/components/admin/AdminNewOrderForm.tsx`
- Modify: `src/components/admin/AdminOrdersPanel.tsx`

**Interfaces:**
- Consumes: `createOrder` (Task 2); `isValidOrderItem`, `isValidDeliveryAddress`, `trimDeliveryAddress` (Task 3); `GET /api/admin/users` (existing, already returns `zipCode`/`street`/`number`/`neighborhood`/`city`/`state`/`approvalStatus`); `FlavorRow` (existing, `src/components/FlavorRow.tsx`); `Cart`/`cartEntries`/`cartKey` (existing, `src/lib/cart.ts`); `flavors`, `orderTotal` (existing, `src/lib/data.ts`).
- Produces: `POST /api/admin/orders`; `AdminNewOrderForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void })`.

- [ ] **Step 1: Add `POST /api/admin/orders`**

Modify `src/app/api/admin/orders/route.ts` — keep the existing `GET`, add imports and a `POST` handler:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createOrder, listAllOrders } from "@/lib/orders";
import { isValidDeliveryAddress, isValidOrderItem, trimDeliveryAddress } from "@/lib/order-validation";
import { pool } from "@/lib/db";
import { statusFlow, type OrderStatus } from "@/lib/data";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const statusParam = new URL(request.url).searchParams.get("status");
  const status = statusFlow.includes(statusParam as OrderStatus) ? (statusParam as OrderStatus) : undefined;

  const orders = await listAllOrders(status);
  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const body = await request.json();
  const customerId = typeof body.customerId === "string" ? body.customerId : "";
  const endCustomerName = typeof body.endCustomerName === "string" ? body.endCustomerName.trim() : "";
  const items = Array.isArray(body.items) ? body.items : [];
  const delivery = body.delivery;

  if (endCustomerName === "" || items.length === 0 || !items.every(isValidOrderItem) || !isValidDeliveryAddress(delivery)) {
    return NextResponse.json({ message: "Pedido inválido" }, { status: 400 });
  }

  const customerCheck = await pool.query(
    `select 1 from "user" where id = $1 and role = 'customer' and "approvalStatus" = 'approved'`,
    [customerId],
  );
  if (customerCheck.rows.length === 0) {
    return NextResponse.json({ message: "Empresa inválida" }, { status: 400 });
  }

  const order = await createOrder({
    customerId,
    endCustomerName,
    items,
    source: "manual",
    delivery: trimDeliveryAddress(delivery),
  });
  return NextResponse.json({ order }, { status: 201 });
}
```

- [ ] **Step 2: Write `AdminNewOrderForm`**

`src/components/admin/AdminNewOrderForm.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { flavors, orderTotal, type DeliveryAddress, type FlavorId } from "@/lib/data";
import { cartEntries, cartKey, type Cart } from "@/lib/cart";
import { FlavorRow } from "@/components/FlavorRow";

interface Company {
  id: string;
  companyName: string;
  approvalStatus: "pending" | "approved" | "rejected";
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}

const emptyAddress: DeliveryAddress = {
  zipCode: "",
  street: "",
  number: "",
  neighborhood: "",
  city: "",
  state: "",
};

interface AdminNewOrderFormProps {
  onClose: () => void;
  onCreated: () => void;
}

export function AdminNewOrderForm({ onClose, onCreated }: AdminNewOrderFormProps) {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [endCustomerName, setEndCustomerName] = useState("");
  const [address, setAddress] = useState<DeliveryAddress>(emptyAddress);
  const [cart, setCart] = useState<Cart>({});
  const [expandedFlavorId, setExpandedFlavorId] = useState<FlavorId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) => response.json())
      .then((data) => setCompanies((data.users as Company[]).filter((user) => user.approvalStatus === "approved")))
      .catch(() => setError("Não foi possível carregar as empresas."));
  }, []);

  const selectCompany = (id: string) => {
    setCompanyId(id);
    const company = companies?.find((candidate) => candidate.id === id);
    if (company) {
      setAddress({
        zipCode: company.zipCode,
        street: company.street,
        number: company.number,
        neighborhood: company.neighborhood,
        city: company.city,
        state: company.state,
      });
    }
  };

  const entries = cartEntries(cart);
  const total = orderTotal(entries);
  const canSubmit =
    companyId !== "" &&
    endCustomerName.trim() !== "" &&
    entries.length > 0 &&
    Object.values(address).every((value) => value.trim() !== "");

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: companyId,
          endCustomerName: endCustomerName.trim(),
          items: entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty })),
          delivery: address,
        }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível criar o pedido.");
        return;
      }
      onCreated();
    } catch {
      setError("Não foi possível criar o pedido. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Novo pedido</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        <div className="mt-4">
          <label className="text-xs font-semibold text-brand-ink" htmlFor="new-order-company">
            Empresa
          </label>
          <select
            id="new-order-company"
            value={companyId}
            onChange={(event) => selectCompany(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          >
            <option value="">{companies === null ? "Carregando..." : "Selecione"}</option>
            {companies?.map((company) => (
              <option key={company.id} value={company.id}>
                {company.companyName}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3">
          <label className="text-xs font-semibold text-brand-ink" htmlFor="new-order-end-customer">
            Nome do cliente
          </label>
          <input
            id="new-order-end-customer"
            value={endCustomerName}
            onChange={(event) => setEndCustomerName(event.target.value)}
            placeholder="Quem está pedindo?"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>

        <div className="mt-4 border-t border-brand-dark/10 pt-4">
          <p className="text-xs font-semibold text-brand-ink">Endereço de entrega</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <input
              value={address.zipCode}
              onChange={(event) => setAddress((current) => ({ ...current, zipCode: event.target.value }))}
              placeholder="CEP"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.number}
              onChange={(event) => setAddress((current) => ({ ...current, number: event.target.value }))}
              placeholder="Número"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.street}
              onChange={(event) => setAddress((current) => ({ ...current, street: event.target.value }))}
              placeholder="Rua"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.neighborhood}
              onChange={(event) => setAddress((current) => ({ ...current, neighborhood: event.target.value }))}
              placeholder="Bairro"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.city}
              onChange={(event) => setAddress((current) => ({ ...current, city: event.target.value }))}
              placeholder="Cidade"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.state}
              onChange={(event) => setAddress((current) => ({ ...current, state: event.target.value }))}
              placeholder="UF"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
          </div>
        </div>

        <div className="mt-4 border-t border-brand-dark/10 pt-4">
          <p className="text-xs font-semibold text-brand-ink">Itens</p>
          <div className="mt-2 flex flex-col gap-2">
            {flavors.map((flavor) => (
              <FlavorRow
                key={flavor.id}
                flavor={flavor}
                cart={cart}
                expanded={expandedFlavorId === flavor.id}
                onToggle={() => setExpandedFlavorId((current) => (current === flavor.id ? null : flavor.id))}
                onIncrement={(sizeId) => {
                  const key = cartKey(flavor.id, sizeId);
                  setCart((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
                }}
                onDecrement={(sizeId) => {
                  const key = cartKey(flavor.id, sizeId);
                  setCart((current) => {
                    const qty = (current[key] ?? 0) - 1;
                    const next = { ...current };
                    if (qty <= 0) delete next[key];
                    else next[key] = qty;
                    return next;
                  });
                }}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={!canSubmit || submitting}
          onClick={submit}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Criando..." : "Criar pedido"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Wire it into `AdminOrdersPanel`**

Modify `src/components/admin/AdminOrdersPanel.tsx`.

Update the import line:

```ts
import { flavorById, sizeById, statusFlow, statusMeta, type DeliveryAddress, type FlavorId, type OrderSource, type OrderStatus, type SizeId } from "@/lib/data";
import { AdminNewOrderForm } from "@/components/admin/AdminNewOrderForm";
```

Replace the `AdminOrder` interface (leave `AdminOrderItem` above it and the `filters` array below it untouched):

```ts
interface AdminOrder {
  id: string;
  customer: string;
  companyName: string;
  items: AdminOrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  source: OrderSource;
  deliveryAddress: DeliveryAddress;
}
```

Then, right after the `filters` array and before `export function AdminOrdersPanel()`, add:

```ts
const sourceBadgeMeta: Record<OrderSource, { label: string; className: string }> = {
  site: { label: "Site", className: "bg-sky-100 text-sky-700" },
  manual: { label: "Manual", className: "bg-violet-100 text-violet-700" },
};
```

Replace the body of `AdminOrdersPanel` (from `export function AdminOrdersPanel()` through its closing brace) with:

```tsx
export function AdminOrdersPanel() {
  const [filter, setFilter] = useState<OrderStatus | "todos">("todos");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);

  const load = (status: OrderStatus | "todos") => {
    const query = status === "todos" ? "" : `?status=${status}`;
    fetch(`/api/admin/orders${query}`)
      .then((response) => response.json())
      .then((data) => setOrders(data.orders))
      .catch(() => setError("Não foi possível carregar os pedidos."));
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const selectFilter = (next: OrderStatus | "todos") => {
    setOrders(null);
    setError(null);
    setFilter(next);
  };

  const updateStatus = async (id: string, status: OrderStatus) => {
    const response = await fetch(`/api/admin/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) return;
    const { order } = await response.json();
    setOrders((current) => (current ? current.map((existing) => (existing.id === id ? order : existing)) : current));
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {filters.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => selectFilter(option.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
                filter === option.id ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowNewOrder(true)}
          className="shrink-0 rounded-full bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
        >
          Novo pedido
        </button>
      </div>

      {orders === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}
      {orders !== null && orders.length === 0 && (
        <p className="mt-4 text-sm text-brand-ink/70">Nenhum pedido por aqui.</p>
      )}

      <div className="mt-4 space-y-3">
        {orders?.map((order) => (
          <div key={order.id} className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-display text-base text-brand-dark">{order.companyName}</p>
                <p className="text-xs text-brand-ink/60">
                  {order.id} · Cliente final: {order.customer} · {order.createdAt}
                </p>
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${sourceBadgeMeta[order.source].className}`}
                >
                  {sourceBadgeMeta[order.source].label}
                </span>
              </div>
              <select
                value={order.status}
                onChange={(event) => updateStatus(order.id, event.target.value as OrderStatus)}
                className="rounded-full px-3 py-1 text-xs font-semibold text-white outline-none"
                style={{ backgroundColor: statusMeta[order.status].color }}
              >
                {statusFlow.map((status) => (
                  <option key={status} value={status}>
                    {statusMeta[status].label}
                  </option>
                ))}
              </select>
            </div>

            <ul className="mt-3 space-y-1 text-sm text-brand-ink">
              {order.items.map((item) => (
                <li key={`${item.flavorId}-${item.sizeId}`}>
                  {flavorById[item.flavorId].name} · {sizeById(item.flavorId, item.sizeId).label} × {item.qty}
                </li>
              ))}
            </ul>

            <p className="mt-2 text-xs text-brand-ink/60">
              Entregar em: {order.deliveryAddress.street}, {order.deliveryAddress.number} · {order.deliveryAddress.neighborhood} ·{" "}
              {order.deliveryAddress.city}/{order.deliveryAddress.state} · CEP {order.deliveryAddress.zipCode}
            </p>

            <p className="mt-3 border-t border-brand-dark/5 pt-3 font-display text-sm text-brand-dark">
              R$ {order.total.toFixed(2).replace(".", ",")}
            </p>
          </div>
        ))}
      </div>

      {showNewOrder && (
        <AdminNewOrderForm
          onClose={() => setShowNewOrder(false)}
          onCreated={() => {
            setShowNewOrder(false);
            load(filter);
          }}
        />
      )}
    </div>
  );
}
```

Note: this replaces the earlier per-order status `<select>` wholesale for now — Task 6 will change how it handles `entregue` specifically. Leave it exactly as above for this task.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Verify in the browser**

Run: `npm run dev`, log in at `/admin`, open "Pedidos".

1. Every existing order now shows a "Site" badge and a "Entregar em: ..." line with its delivery address.
2. Click "Novo pedido" → pick an approved company from the dropdown → address fields pre-fill with that company's registered address.
3. Type a customer name, add at least one item, submit → modal closes, the new order appears at the top of the list tagged "Manual", with the address you (optionally) edited.
4. Try submitting with an unapproved company pre-selected via a manual API call (skip if none exists) or simply confirm the dropdown only lists approved companies in the first place.

- [ ] **Step 6: Verify via curl**

```bash
curl -s -c admin-cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<password>"}'

curl -s -b admin-cookies.txt -X POST http://localhost:3000/api/admin/orders \
  -H "Content-Type: application/json" \
  -d '{"customerId":"does-not-exist","endCustomerName":"Teste","items":[{"flavorId":"laranja","sizeId":"500","qty":1}],"delivery":{"zipCode":"11111-111","street":"Rua X","number":"10","neighborhood":"Centro","city":"Cidade","state":"UF"}}'
```
Expected: `400 { "message": "Empresa inválida" }`.

Run: `rm -f admin-cookies.txt`

- [ ] **Step 7: Commit**

```bash
git add src/app/api/admin/orders/route.ts src/components/admin/AdminNewOrderForm.tsx src/components/admin/AdminOrdersPanel.tsx
git commit -m "feat: let admin create orders on behalf of a company"
```

---

## Task 5: Daily production report (batch preview + commit)

**Files:**
- Modify: `src/lib/orders.ts`
- Create: `src/app/api/admin/production/route.ts`
- Create: `src/components/admin/AdminProductionReport.tsx`
- Modify: `src/components/admin/AdminOrdersPanel.tsx`

**Interfaces:**
- Consumes: `pool`, `fetchItemsByOrderId`-style aggregation pattern already in `src/lib/orders.ts`.
- Produces:
  - `interface ProductionReport { byFlavorSize: { flavorId: FlavorId; sizeId: SizeId; qty: number }[]; totalOrders: number; totalUnits: number; bySource: { source: OrderSource; orders: number }[] }`
  - `getProductionPreview(): Promise<ProductionReport>`
  - `commitProductionBatch(): Promise<ProductionReport>`
  - `GET /api/admin/production`, `POST /api/admin/production`
  - `AdminProductionReport({ onClose, onConfirmed }: { onClose: () => void; onConfirmed: () => void })`

- [ ] **Step 1: Add the production functions to `src/lib/orders.ts`**

Add near the bottom of the file, after `setOrderStatus`:

```ts
export interface ProductionReport {
  byFlavorSize: { flavorId: FlavorId; sizeId: SizeId; qty: number }[];
  totalOrders: number;
  totalUnits: number;
  bySource: { source: OrderSource; orders: number }[];
}

async function aggregatePendingProduction(client: Pool | PoolClient): Promise<{
  report: ProductionReport;
  orderIds: string[];
}> {
  const { rows: orderRows } = await client.query<{ id: string; source: OrderSource }>(
    `select id, source from "order" where status = 'novo'`,
  );
  const orderIds = orderRows.map((row) => row.id);

  const byFlavorSize: ProductionReport["byFlavorSize"] = [];
  let totalUnits = 0;
  if (orderIds.length > 0) {
    const { rows: itemRows } = await client.query<{ flavor_id: FlavorId; size_id: SizeId; qty: string }>(
      `select flavor_id, size_id, sum(qty) as qty
       from order_item
       where order_id = any($1::text[])
       group by flavor_id, size_id
       order by flavor_id, size_id`,
      [orderIds],
    );
    for (const row of itemRows) {
      const qty = Number(row.qty);
      byFlavorSize.push({ flavorId: row.flavor_id, sizeId: row.size_id, qty });
      totalUnits += qty;
    }
  }

  const bySourceMap = new Map<OrderSource, number>();
  for (const row of orderRows) {
    bySourceMap.set(row.source, (bySourceMap.get(row.source) ?? 0) + 1);
  }

  return {
    orderIds,
    report: {
      byFlavorSize,
      totalOrders: orderIds.length,
      totalUnits,
      bySource: Array.from(bySourceMap.entries()).map(([source, orders]) => ({ source, orders })),
    },
  };
}

export async function getProductionPreview(): Promise<ProductionReport> {
  const { report } = await aggregatePendingProduction(pool);
  return report;
}

export async function commitProductionBatch(): Promise<ProductionReport> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { report, orderIds } = await aggregatePendingProduction(client);
    if (orderIds.length > 0) {
      await client.query(`update "order" set status = 'preparo', updated_at = now() where id = any($1::text[])`, [orderIds]);
    }
    await client.query("COMMIT");
    return report;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
```

Add a new import line at the top of the file for the `pg` types (today `orders.ts` only imports the `pool` instance from `@/lib/db`, never directly from `pg`):

```ts
import type { Pool, PoolClient } from "pg";
```

`aggregatePendingProduction` accepts either a `Pool` or a `PoolClient` — the plain `pool` for the read-only preview, or the transaction's connected `client` for the commit path.

- [ ] **Step 2: Write the route**

`src/app/api/admin/production/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { commitProductionBatch, getProductionPreview } from "@/lib/orders";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const report = await getProductionPreview();
  return NextResponse.json({ report });
}

export async function POST(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const report = await commitProductionBatch();
  return NextResponse.json({ report });
}
```

- [ ] **Step 3: Write `AdminProductionReport`**

`src/components/admin/AdminProductionReport.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { flavorById, sizeById, type FlavorId, type OrderSource, type SizeId } from "@/lib/data";

interface ProductionReport {
  byFlavorSize: { flavorId: FlavorId; sizeId: SizeId; qty: number }[];
  totalOrders: number;
  totalUnits: number;
  bySource: { source: OrderSource; orders: number }[];
}

const sourceLabel: Record<OrderSource, string> = { site: "Site", manual: "Manual" };

interface AdminProductionReportProps {
  onClose: () => void;
  onConfirmed: () => void;
}

export function AdminProductionReport({ onClose, onConfirmed }: AdminProductionReportProps) {
  const [report, setReport] = useState<ProductionReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    fetch("/api/admin/production")
      .then((response) => response.json())
      .then((data) => setReport(data.report))
      .catch(() => setError("Não foi possível gerar o relatório."));
  }, []);

  const confirm = async () => {
    setConfirming(true);
    try {
      const response = await fetch("/api/admin/production", { method: "POST" });
      if (!response.ok) {
        setError("Não foi possível confirmar a produção.");
        return;
      }
      onConfirmed();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Produção do dia</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        {report === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}

        {report !== null && report.totalOrders === 0 && (
          <p className="mt-4 text-sm text-brand-ink/70">Nenhum pedido pendente de produção.</p>
        )}

        {report !== null && report.totalOrders > 0 && (
          <>
            <ul className="mt-4 space-y-1.5 text-sm text-brand-ink">
              {report.byFlavorSize.map((entry) => (
                <li key={`${entry.flavorId}-${entry.sizeId}`} className="flex items-center justify-between">
                  <span>
                    {flavorById[entry.flavorId].name} · {sizeById(entry.flavorId, entry.sizeId).label}
                  </span>
                  <span className="font-semibold text-brand-dark">{entry.qty}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-brand-dark/10 pt-3 text-sm text-brand-ink">
              <p>
                {report.totalOrders} pedido(s) · {report.totalUnits} unidade(s)
              </p>
              <p className="mt-1 text-brand-ink/70">
                {report.bySource.map((entry) => `${sourceLabel[entry.source]}: ${entry.orders}`).join(" · ")}
              </p>
            </div>
          </>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        {report !== null && report.totalOrders > 0 && (
          <button
            type="button"
            disabled={confirming}
            onClick={confirm}
            className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {confirming ? "Confirmando..." : "Confirmar e mover para produção"}
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Wire it into `AdminOrdersPanel`**

Modify `src/components/admin/AdminOrdersPanel.tsx`:

Add the import:

```ts
import { AdminProductionReport } from "@/components/admin/AdminProductionReport";
```

Add a `showProduction` state next to `showNewOrder`:

```ts
const [showProduction, setShowProduction] = useState(false);
```

Add a second button next to "Novo pedido" (inside the same flex container, before it):

```tsx
<button
  type="button"
  onClick={() => setShowProduction(true)}
  className="shrink-0 rounded-full bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
>
  Gerar produção do dia
</button>
```

Add the modal render next to `{showNewOrder && ...}`:

```tsx
{showProduction && (
  <AdminProductionReport
    onClose={() => setShowProduction(false)}
    onConfirmed={() => {
      setShowProduction(false);
      load(filter);
    }}
  />
)}
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Verify via curl**

```bash
curl -s -b admin-cookies.txt http://localhost:3000/api/admin/production
```
(reuse `admin-cookies.txt` from Task 4's curl login, or sign in again)
Expected: `200` with `{ "report": { "byFlavorSize": [...], "totalOrders": N, "totalUnits": M, "bySource": [...] } }` where `N` matches however many orders are currently `novo` in your dev DB.

```bash
curl -s -b admin-cookies.txt -X POST http://localhost:3000/api/admin/production
curl -s -b admin-cookies.txt "http://localhost:3000/api/admin/orders?status=novo"
```
Expected: first call returns the same aggregation; second call now returns `{ "orders": [] }` (everything that was `novo` moved to `preparo`).

Run: `rm -f admin-cookies.txt`

- [ ] **Step 7: Verify in the browser**

Run: `npm run dev`, log in at `/admin`, open "Pedidos".

1. Create at least two `novo` orders first (one via the customer flow from Task 3, one via "Novo pedido" from Task 4) to have something to aggregate.
2. Click "Gerar produção do dia" → the report lists sabor/tamanho/quantidade matching the items you ordered, plus "N pedido(s) · M unidade(s)" and a "Site: 1 · Manual: 1" line.
3. Click "Confirmar e mover para produção" → modal closes, the order list refreshes and those two orders now show the "Em preparo" badge.
4. Open the report again with no `novo` orders left → "Nenhum pedido pendente de produção.", no confirm button.

- [ ] **Step 8: Commit**

```bash
git add src/lib/orders.ts src/app/api/admin/production src/components/admin/AdminProductionReport.tsx src/components/admin/AdminOrdersPanel.tsx
git commit -m "feat: add daily production report with batch status transition"
```

---

## Task 6: Delivery-time quantity adjustment

**Files:**
- Modify: `src/lib/orders.ts`
- Create: `src/app/api/admin/orders/[id]/deliver/route.ts`
- Create: `src/components/admin/AdminDeliverModal.tsx`
- Modify: `src/components/admin/AdminOrdersPanel.tsx`

**Interfaces:**
- Consumes: `isValidOrderItem` (Task 3); `orderTotal`, `sizeById`, `flavorById` (`src/lib/data.ts`); `OrderNotFoundError` (existing, `src/lib/orders.ts`).
- Produces: `deliverOrder(orderId: string, items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[]): Promise<Order>`; `PATCH /api/admin/orders/[id]/deliver`; `AdminDeliverModal({ order, onClose, onDelivered }: { order: AdminOrder; onClose: () => void; onDelivered: () => void })`.

- [ ] **Step 1: Add `deliverOrder` to `src/lib/orders.ts`**

Add after `commitProductionBatch`:

```ts
export async function deliverOrder(
  orderId: string,
  items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[],
): Promise<Order> {
  const total = orderTotal(items);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`delete from order_item where order_id = $1`, [orderId]);
    for (const item of items) {
      const price = sizeById(item.flavorId, item.sizeId).price;
      await client.query(
        `insert into order_item (order_id, flavor_id, size_id, qty, unit_price) values ($1, $2, $3, $4, $5)`,
        [orderId, item.flavorId, item.sizeId, item.qty, price],
      );
    }
    const { rows } = await client.query<OrderRow>(
      `update "order" set status = 'entregue', total = $2, updated_at = now() where id = $1
       returning id, end_customer_name, status, total, created_at, source,
                 delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state`,
      [orderId, total],
    );
    const row = rows[0];
    if (!row) throw new OrderNotFoundError();
    await client.query("COMMIT");
    return toOrder(row, items);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
```

- [ ] **Step 2: Write the route**

`src/app/api/admin/orders/[id]/deliver/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { deliverOrder, OrderNotFoundError } from "@/lib/orders";
import { isValidOrderItem } from "@/lib/order-validation";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const body = await request.json();
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || !items.every(isValidOrderItem)) {
    return NextResponse.json({ message: "Itens inválidos" }, { status: 400 });
  }

  const { id } = await params;
  try {
    const order = await deliverOrder(id, items);
    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof OrderNotFoundError) {
      return NextResponse.json({ message: "Pedido não encontrado" }, { status: 404 });
    }
    throw error;
  }
}
```

- [ ] **Step 3: Write `AdminDeliverModal`**

`src/components/admin/AdminDeliverModal.tsx`:

```tsx
"use client";

import { useState } from "react";
import { flavors, orderTotal, sizeById, type FlavorId, type SizeId } from "@/lib/data";

interface DeliverableItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

interface DeliverableOrder {
  id: string;
  customer: string;
  items: DeliverableItem[];
}

interface AdminDeliverModalProps {
  order: DeliverableOrder;
  onClose: () => void;
  onDelivered: () => void;
}

export function AdminDeliverModal({ order, onClose, onDelivered }: AdminDeliverModalProps) {
  const [items, setItems] = useState<DeliverableItem[]>(order.items);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setQty = (flavorId: FlavorId, sizeId: SizeId, qty: number) => {
    setItems((current) => {
      const exists = current.some((item) => item.flavorId === flavorId && item.sizeId === sizeId);
      if (qty <= 0) {
        return current.filter((item) => !(item.flavorId === flavorId && item.sizeId === sizeId));
      }
      if (exists) {
        return current.map((item) => (item.flavorId === flavorId && item.sizeId === sizeId ? { ...item, qty } : item));
      }
      return [...current, { flavorId, sizeId, qty }];
    });
  };

  const qtyFor = (flavorId: FlavorId, sizeId: SizeId) =>
    items.find((item) => item.flavorId === flavorId && item.sizeId === sizeId)?.qty ?? 0;

  const total = orderTotal(items);

  const confirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}/deliver`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível confirmar a entrega.");
        return;
      }
      onDelivered();
    } catch {
      setError("Não foi possível confirmar a entrega. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Confirmar entrega · {order.id}</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>
        <p className="mt-1 text-xs text-brand-ink/60">
          Ajuste as quantidades se o cliente pediu mais (ou menos) na hora da entrega.
        </p>

        <div className="mt-4 space-y-3">
          {flavors.map((flavor) => (
            <div key={flavor.id} className="rounded-2xl bg-brand-cream p-3">
              <p className="text-sm font-semibold text-brand-dark">{flavor.name}</p>
              <ul className="mt-2 space-y-2">
                {flavor.sizes.map((size) => {
                  const qty = qtyFor(flavor.id, size.id);
                  return (
                    <li key={size.id} className="flex items-center justify-between">
                      <span className="text-sm text-brand-ink">{size.label}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQty(flavor.id, size.id, qty - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-brand-dark ring-1 ring-brand-dark/10 active:scale-90"
                        >
                          −
                        </button>
                        <span className="w-5 text-center text-sm font-semibold text-brand-dark">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(flavor.id, size.id, qty + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-brand-dark ring-1 ring-brand-dark/10 active:scale-90"
                        >
                          +
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-brand-dark/10 pt-3">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={items.length === 0 || submitting}
          onClick={confirm}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Confirmando..." : "Confirmar entrega"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Wire it into `AdminOrdersPanel`**

Modify `src/components/admin/AdminOrdersPanel.tsx`:

Add the import:

```ts
import { AdminDeliverModal } from "@/components/admin/AdminDeliverModal";
```

Add a `deliveringOrder` state next to `showProduction`:

```ts
const [deliveringOrder, setDeliveringOrder] = useState<AdminOrder | null>(null);
```

Add a handler right above the `return (`:

```ts
const handleStatusChange = (order: AdminOrder, next: OrderStatus) => {
  if (next === "entregue") {
    setDeliveringOrder(order);
    return;
  }
  updateStatus(order.id, next);
};
```

Replace the `<select>`'s `onChange`:

```tsx
onChange={(event) => handleStatusChange(order, event.target.value as OrderStatus)}
```

Add the modal render next to the other two (`{showNewOrder && ...}`, `{showProduction && ...}`):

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

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Verify in the browser**

Run: `npm run dev`, log in at `/admin`, open "Pedidos".

1. Pick an order that isn't `entregue` yet, change its status dropdown to "Entregue" → instead of an immediate flip, a modal opens showing its current items with +/- controls.
2. Increase one item's quantity by a few units, confirm → modal closes, the order shows "Entregue" and the total reflects the higher quantity.
3. Reload the page → the change persisted (both the higher qty and the new total).
4. Change a *different* order to "Em preparo" or "Pronto" → still flips immediately via the dropdown, no modal (untouched behavior).

- [ ] **Step 7: Verify via curl**

```bash
curl -s -c admin-cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<password>"}'

curl -s -b admin-cookies.txt -X PATCH http://localhost:3000/api/admin/orders/does-not-exist/deliver \
  -H "Content-Type: application/json" \
  -d '{"items":[{"flavorId":"laranja","sizeId":"500","qty":1}]}'
```
Expected: `404 { "message": "Pedido não encontrado" }`.

Run: `rm -f admin-cookies.txt`

- [ ] **Step 8: Commit**

```bash
git add src/lib/orders.ts src/app/api/admin/orders/[id]/deliver src/components/admin/AdminDeliverModal.tsx src/components/admin/AdminOrdersPanel.tsx
git commit -m "feat: adjust item quantities when confirming delivery"
```

---

## Task 7: Remove customer self-advance

**Files:**
- Modify: `src/components/OrderCard.tsx`
- Modify: `src/components/OrdersPanel.tsx`
- Modify: `src/app/page.tsx`
- Delete: `src/app/api/orders/[id]/advance/route.ts`
- Modify: `src/lib/orders.ts`

**Interfaces:**
- Removes: `advanceOrderStatus`, `OrderForbiddenError`, `OrderTerminalStatusError` from `src/lib/orders.ts` (no remaining callers after this task); `OrderCard`'s `onAdvance` prop; `OrdersPanel`'s `onAdvance` prop.

- [ ] **Step 1: Make `OrderCard` read-only**

Replace `src/components/OrderCard.tsx` entirely:

```tsx
import { flavorById, sizeById, statusMeta, type Order } from "@/lib/data";
import { CheckIcon, ClockIcon, flavorIcons } from "@/components/icons";

interface OrderCardProps {
  order: Order;
}

export function OrderCard({ order }: OrderCardProps) {
  const meta = statusMeta[order.status];

  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-brand-dark/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-brand-dark">{order.customer}</p>
          <p className="text-xs text-brand-ink/60">
            {order.id} · {order.createdAt}
          </p>
        </div>
        <span
          className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white"
          style={{ backgroundColor: meta.color }}
        >
          {order.status === "preparo" && <ClockIcon className="h-3.5 w-3.5" />}
          {(order.status === "pronto" || order.status === "entregue") && (
            <CheckIcon className="h-3.5 w-3.5" />
          )}
          {meta.label}
        </span>
      </div>

      <ul className="mt-3 space-y-1.5">
        {order.items.map((item) => {
          const flavor = flavorById[item.flavorId];
          const size = sizeById(item.flavorId, item.sizeId);
          const Icon = flavorIcons[item.flavorId];
          return (
            <li key={`${item.flavorId}-${item.sizeId}`} className="flex items-center gap-2 text-sm text-brand-ink">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: flavor.color }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1">
                {flavor.name} · {size.label}
              </span>
              <span className="font-semibold text-brand-dark">x{item.qty}</span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-brand-dark/5 pt-3">
        <span className="font-display text-sm text-brand-dark">
          R$ {order.total.toFixed(2).replace(".", ",")}
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Drop `onAdvance` from `OrdersPanel`**

Replace `src/components/OrdersPanel.tsx` entirely:

```tsx
import type { Order } from "@/lib/data";
import { OrderCard } from "@/components/OrderCard";

interface OrdersPanelProps {
  orders: Order[];
}

export function OrdersPanel({ orders }: OrdersPanelProps) {
  return (
    <div className="px-4 pb-4 pt-2">
      <h1 className="font-display text-lg text-brand-dark">Pedidos</h1>
      <p className="mt-1 text-sm text-brand-ink/70">Acompanhe o status de cada pedido.</p>

      {orders.length === 0 ? (
        <p className="mt-10 text-center text-sm text-brand-ink/70">Nenhum pedido por aqui ainda.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Remove `advanceStatus` from `page.tsx`**

Modify `src/app/page.tsx`:

Delete the `advanceStatus` function entirely (the one calling `PATCH /api/orders/${id}/advance`).

Update the `OrdersPanel` usage (drop `onAdvance`):

```tsx
<OrdersPanel orders={orders} />
```

- [ ] **Step 4: Delete the advance route and its lib functions**

Run: `rm -rf "src/app/api/orders/[id]"`

Modify `src/lib/orders.ts` — remove:
- `export class OrderForbiddenError extends Error {}`
- `export class OrderTerminalStatusError extends Error {}`
- the entire `advanceOrderStatus` function

Keep `OrderNotFoundError` (still used by `setOrderStatus` and `deliverOrder`) and everything else untouched.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Verify in the browser**

Run: `npm run dev`, log in as an approved customer at `/`.

1. Open the "Pedidos" tab → every order card shows status/items/total, no button at the bottom.
2. Confirm there's no way to change an order's status from this screen at all.

- [ ] **Step 7: Verify via curl**

```bash
curl -s -o /dev/null -w "%{http_code}" -X PATCH http://localhost:3000/api/orders/P-104/advance
```
Expected: `404` (route no longer exists).

- [ ] **Step 8: Commit**

```bash
git add src/components/OrderCard.tsx src/components/OrdersPanel.tsx src/app/page.tsx src/lib/orders.ts
git rm -r "src/app/api/orders/[id]"
git commit -m "feat: remove customer self-service status advance"
```

---

## Task 8: End-to-end pass

**Files:** none (verification only).

- [ ] **Step 1: Full manual run-through**

Run: `npm run dev`. With a fresh browser session:

1. Log in as an approved customer at `/` → place an order, filling in a delivery address different from the pre-filled one → order appears in "Pedidos" with status "Novo".
2. Log in at `/admin` → "Pedidos" tab shows that order tagged "Site", with the edited delivery address printed under the items.
3. Click "Novo pedido" → create a second order for the same (or another approved) company → appears tagged "Manual".
4. Click "Gerar produção do dia" → preview shows the combined sabor/tamanho totals for both orders, "2 pedido(s)", and a "Site: 1 · Manual: 1" breakdown. Confirm it.
5. Both orders now show "Em preparo". Advance one to "Pronto" via its dropdown (immediate, no modal).
6. Change that same order's status to "Entregue" → the quantity-adjustment modal opens; bump a quantity up, confirm → order shows "Entregue" with the recalculated total.
7. Back on `/` as the customer who placed the first order → its card reflects the same "Entregue" status (or whichever status you left it at) — read-only, no button.
8. `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/admin/production` (no cookie) → `403`.
9. `curl -s -o /dev/null -w "%{http_code}" -X PATCH http://localhost:3000/api/orders/P-101/advance` (any order id) → `404`.

Expected: every step above matches, with no console errors in the browser dev tools during the whole run.

- [ ] **Step 2: Clean up test artifacts**

Run: `rm -f cookies.txt admin-cookies.txt scratch-check.sql`

No commit needed for this task — it's verification only.
