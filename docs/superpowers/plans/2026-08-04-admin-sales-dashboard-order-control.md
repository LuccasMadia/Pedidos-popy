# Admin Sales Dashboard, Order Control & Full Approval Queue — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist orders in Postgres and give `/admin` three tabs — Vendas (sales dashboard), Pedidos (all orders across customers), Cadastros (every user with an approval-status badge) — replacing the single pending-only approval queue.

**Architecture:** New `order`/`order_item` tables own by this app (separate from better-auth's tables), a `src/lib/orders.ts` data-access module used by both customer- and admin-facing route handlers, and a tabbed `/admin` shell that mounts three new client components. The customer panel (`src/app/page.tsx`) switches from local mock state to fetching/posting through the new `/api/orders*` routes.

**Tech Stack:** Next.js App Router route handlers, `pg` (raw SQL, no ORM — matches the rest of the codebase), `recharts` (new dependency, for the revenue chart), Tailwind v4.

**Testing note:** This project has no automated test runner (no `jest`/`vitest` in `package.json`, and the two prior specs for this codebase explicitly chose manual validation over an automated suite). Every task below ends in a **manual verification step** with exact commands/actions and expected results, instead of an automated test — that matches the existing convention rather than introducing a new one unasked.

## Global Constraints

- No ORM — all queries go through `pool.query`/`pool.connect()` from `src/lib/db.ts`, matching every existing route handler.
- `route.ts` handlers read the session via `auth.api.getSession({ headers: request.headers })`, exactly like the existing admin routes — not `next/headers`.
- `pg` returns `numeric` columns as strings — every value read from a `numeric(10,2)` column must go through `Number(...)` before being put in a JSON response or arithmetic.
- The customer-facing panel (`src/app/page.tsx`) stays `max-w-md` / mobile-first — only `/admin` widens.
- `src/lib/data.ts` remains the single source of truth for flavors, sizes and prices — no products table.
- Server always recomputes order totals/prices from `src/lib/data.ts`; never trusts a price sent by the client.

---

## Task 1: Orders schema migration

**Files:**
- Create: `migrations/0001_orders.sql`
- Create: `scripts/run-sql.ts`

**Interfaces:**
- Produces: Postgres objects `order_number_seq`, `"order"` table, `order_item` table (columns as below) — every later task depends on these existing.

- [ ] **Step 1: Write the migration file**

`migrations/0001_orders.sql`:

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

- [ ] **Step 2: Write a tiny SQL-file runner script**

There's no `psql` dependency anywhere else in this project (every other one-off DB task, like `scripts/create-admin.ts`, is a `tsx` script using the shared `pg.Pool`), so migrations run the same way instead of requiring the Postgres CLI to be installed.

`scripts/run-sql.ts`:

```ts
import { readFileSync } from "fs";
import { pool } from "../src/lib/db";

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Usage: npx tsx scripts/run-sql.ts <path/to/file.sql>");
    process.exit(1);
  }
  const sql = readFileSync(filePath, "utf-8");
  const result = await pool.query(sql);
  // Multi-statement SQL strings resolve to an array of results (one per statement) instead of a single result object.
  const results = Array.isArray(result) ? result : [result];
  const withRows = results.filter((r) => r.rows.length > 0);
  if (withRows.length > 0) {
    for (const r of withRows) console.table(r.rows);
  } else {
    console.log(`Applied ${filePath}`);
  }
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 3: Run the migration**

Run: `npx tsx --env-file=.env.local scripts/run-sql.ts migrations/0001_orders.sql` (the `--env-file` flag is required — `.env.local` isn't loaded automatically outside of `next dev`)
Expected: `Applied migrations/0001_orders.sql`, no errors.

- [ ] **Step 4: Verify the schema manually**

Create a temp file `scratch-check.sql` (not committed — delete it after this step):
```sql
select column_name, data_type from information_schema.columns where table_name = 'order' order by ordinal_position;
```

Run: `npx tsx --env-file=.env.local scripts/run-sql.ts scratch-check.sql`
Expected: a printed table with rows for `id (text)`, `customer_id (text)`, `end_customer_name (text)`, `status (text)`, `total (numeric)`, `created_at (timestamp with time zone)`, `updated_at (timestamp with time zone)`.

Run: `rm scratch-check.sql`

- [ ] **Step 5: Commit**

```bash
git add migrations/0001_orders.sql scripts/run-sql.ts
git commit -m "feat: add order and order_item tables"
```

---

## Task 2: Orders data-access module

**Files:**
- Create: `src/lib/orders.ts`

**Interfaces:**
- Consumes: `pool` from `src/lib/db.ts`; `orderTotal`, `sizeById`, `statusFlow`, and types `FlavorId`, `SizeId`, `Order`, `OrderItem`, `OrderStatus` from `src/lib/data.ts`.
- Produces (used by Tasks 3–4 and the admin routes in Task 5):
  - `class OrderNotFoundError extends Error {}`
  - `class OrderForbiddenError extends Error {}`
  - `class OrderTerminalStatusError extends Error {}`
  - `interface AdminOrder extends Order { companyName: string }`
  - `interface SalesSummary { totalRevenue: number; orderCount: number; avgTicket: number; revenueByDay: { date: string; revenue: number }[]; topFlavors: { flavorId: FlavorId; qty: number }[]; statusBreakdown: { status: OrderStatus; count: number }[] }`
  - `createOrder(input: { customerId: string; endCustomerName: string; items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[] }): Promise<Order>`
  - `listOrdersForCustomer(customerId: string): Promise<Order[]>`
  - `listAllOrders(status?: OrderStatus): Promise<AdminOrder[]>`
  - `advanceOrderStatus(orderId: string, requesterId: string, isAdmin: boolean): Promise<Order>`
  - `setOrderStatus(orderId: string, status: OrderStatus): Promise<Order>`
  - `getSalesSummary(days: number): Promise<SalesSummary>`

- [ ] **Step 1: Write the module**

`src/lib/orders.ts`:

```ts
import { pool } from "@/lib/db";
import {
  orderTotal,
  sizeById,
  statusFlow,
  type FlavorId,
  type Order,
  type OrderItem,
  type OrderStatus,
  type SizeId,
} from "@/lib/data";

export class OrderNotFoundError extends Error {}
export class OrderForbiddenError extends Error {}
export class OrderTerminalStatusError extends Error {}

interface OrderRow {
  id: string;
  end_customer_name: string;
  status: OrderStatus;
  total: string;
  created_at: Date;
}

export interface AdminOrder extends Order {
  companyName: string;
}

export interface SalesSummary {
  totalRevenue: number;
  orderCount: number;
  avgTicket: number;
  revenueByDay: { date: string; revenue: number }[];
  topFlavors: { flavorId: FlavorId; qty: number }[];
  statusBreakdown: { status: OrderStatus; count: number }[];
}

function formatOrderTimestamp(date: Date): string {
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function fetchItemsByOrderId(orderIds: string[]): Promise<Map<string, OrderItem[]>> {
  const map = new Map<string, OrderItem[]>();
  if (orderIds.length === 0) return map;
  const { rows } = await pool.query<{ order_id: string; flavor_id: FlavorId; size_id: SizeId; qty: number }>(
    `select order_id, flavor_id, size_id, qty from order_item where order_id = any($1::text[])`,
    [orderIds],
  );
  for (const row of rows) {
    const list = map.get(row.order_id) ?? [];
    list.push({ flavorId: row.flavor_id, sizeId: row.size_id, qty: row.qty });
    map.set(row.order_id, list);
  }
  return map;
}

function toOrder(row: OrderRow, items: OrderItem[]): Order {
  return {
    id: row.id,
    customer: row.end_customer_name,
    items,
    total: Number(row.total),
    status: row.status,
    createdAt: formatOrderTimestamp(row.created_at),
  };
}

export async function createOrder(input: {
  customerId: string;
  endCustomerName: string;
  items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[];
}): Promise<Order> {
  const total = orderTotal(input.items);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<OrderRow>(
      `insert into "order" (id, customer_id, end_customer_name, status, total)
       values ('P-' || nextval('order_number_seq')::text, $1, $2, 'novo', $3)
       returning id, end_customer_name, status, total, created_at`,
      [input.customerId, input.endCustomerName, total],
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

export async function listOrdersForCustomer(customerId: string): Promise<Order[]> {
  const { rows } = await pool.query<OrderRow>(
    `select id, end_customer_name, status, total, created_at from "order" where customer_id = $1 order by created_at desc`,
    [customerId],
  );
  const itemsByOrder = await fetchItemsByOrderId(rows.map((row) => row.id));
  return rows.map((row) => toOrder(row, itemsByOrder.get(row.id) ?? []));
}

export async function listAllOrders(status?: OrderStatus): Promise<AdminOrder[]> {
  const params: unknown[] = [];
  let whereClause = "";
  if (status) {
    params.push(status);
    whereClause = "where o.status = $1";
  }
  const { rows } = await pool.query<OrderRow & { companyName: string }>(
    `select o.id, o.end_customer_name, o.status, o.total, o.created_at, u."companyName"
     from "order" o
     join "user" u on u.id = o.customer_id
     ${whereClause}
     order by o.created_at desc`,
    params,
  );
  const itemsByOrder = await fetchItemsByOrderId(rows.map((row) => row.id));
  return rows.map((row) => ({ ...toOrder(row, itemsByOrder.get(row.id) ?? []), companyName: row.companyName }));
}

export async function setOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
  const { rows } = await pool.query<OrderRow>(
    `update "order" set status = $2, updated_at = now() where id = $1
     returning id, end_customer_name, status, total, created_at`,
    [orderId, status],
  );
  const row = rows[0];
  if (!row) throw new OrderNotFoundError();
  const itemsByOrder = await fetchItemsByOrderId([row.id]);
  return toOrder(row, itemsByOrder.get(row.id) ?? []);
}

export async function advanceOrderStatus(orderId: string, requesterId: string, isAdmin: boolean): Promise<Order> {
  const { rows } = await pool.query<{ status: OrderStatus; customer_id: string }>(
    `select status, customer_id from "order" where id = $1`,
    [orderId],
  );
  const current = rows[0];
  if (!current) throw new OrderNotFoundError();
  if (!isAdmin && current.customer_id !== requesterId) throw new OrderForbiddenError();
  const next = statusFlow[statusFlow.indexOf(current.status) + 1];
  if (!next) throw new OrderTerminalStatusError();
  return setOrderStatus(orderId, next);
}

export async function getSalesSummary(days: number): Promise<SalesSummary> {
  const [totalsResult, revenueByDayResult, topFlavorsResult, statusBreakdownResult] = await Promise.all([
    pool.query<{ total_revenue: string; order_count: string }>(
      `select coalesce(sum(total), 0) as total_revenue, count(*) as order_count
       from "order" where created_at >= now() - ($1::int * interval '1 day')`,
      [days],
    ),
    pool.query<{ date: Date; revenue: string }>(
      `select gs.day::date as date, coalesce(sum(o.total), 0) as revenue
       from generate_series(now() - (($1::int - 1) * interval '1 day'), now(), interval '1 day') gs(day)
       left join "order" o on o.created_at::date = gs.day::date
       group by gs.day
       order by gs.day`,
      [days],
    ),
    pool.query<{ flavor_id: FlavorId; qty: string }>(
      `select oi.flavor_id, sum(oi.qty) as qty
       from order_item oi
       join "order" o on o.id = oi.order_id
       where o.created_at >= now() - ($1::int * interval '1 day')
       group by oi.flavor_id
       order by qty desc
       limit 5`,
      [days],
    ),
    pool.query<{ status: OrderStatus; count: string }>(
      `select status, count(*) as count
       from "order"
       where created_at >= now() - ($1::int * interval '1 day')
       group by status`,
      [days],
    ),
  ]);

  const totals = totalsResult.rows[0];
  const totalRevenue = Number(totals.total_revenue);
  const orderCount = Number(totals.order_count);

  return {
    totalRevenue,
    orderCount,
    avgTicket: orderCount === 0 ? 0 : totalRevenue / orderCount,
    revenueByDay: revenueByDayResult.rows.map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      revenue: Number(row.revenue),
    })),
    topFlavors: topFlavorsResult.rows.map((row) => ({ flavorId: row.flavor_id, qty: Number(row.qty) })),
    statusBreakdown: statusBreakdownResult.rows.map((row) => ({ status: row.status, count: Number(row.count) })),
  };
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors referencing `src/lib/orders.ts`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/orders.ts
git commit -m "feat: add orders data-access module"
```

---

## Task 3: `requireAdmin` helper + refactor existing admin routes

**Files:**
- Create: `src/lib/require-admin.ts`
- Modify: `src/app/api/admin/users/[id]/approve/route.ts`
- Modify: `src/app/api/admin/users/[id]/reject/route.ts`

**Interfaces:**
- Produces: `requireAdmin(request: Request): Promise<{ session: Session; response: null } | { session: null; response: NextResponse }>` (where `Session` is whatever `auth.api.getSession` resolves to — import its type via `Awaited<ReturnType<typeof auth.api.getSession>>` narrowed to non-null).
- Consumed by: every admin route in this task and Task 5.

This is a small, targeted refactor: three admin routes already duplicate the same `!session || session.user.role !== "admin"` check, and Task 5 is about to add four more copies of it.

- [ ] **Step 1: Write the helper**

`src/lib/require-admin.ts`:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

export async function requireAdmin(
  request: Request,
): Promise<{ session: Session; response: null } | { session: null; response: NextResponse }> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return { session: null, response: NextResponse.json({ message: "Acesso negado" }, { status: 403 }) };
  }
  return { session, response: null };
}
```

- [ ] **Step 2: Use it in the approve route**

Modify `src/app/api/admin/users/[id]/approve/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const { id } = await params;
  await pool.query(`update "user" set "approvalStatus" = 'approved' where id = $1`, [id]);

  return NextResponse.json({ success: true });
}
```

- [ ] **Step 3: Use it in the reject route**

Modify `src/app/api/admin/users/[id]/reject/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const { id } = await params;
  await pool.query(`update "user" set "approvalStatus" = 'rejected' where id = $1`, [id]);

  return NextResponse.json({ success: true });
}
```

- [ ] **Step 4: Verify manually**

Run: `npm run dev`, then in another terminal, hit approve without a session:

Run: `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/admin/users/does-not-exist/approve`
Expected: `403`

- [ ] **Step 5: Commit**

```bash
git add src/lib/require-admin.ts src/app/api/admin/users/[id]/approve/route.ts src/app/api/admin/users/[id]/reject/route.ts
git commit -m "refactor: extract requireAdmin helper for admin routes"
```

---

## Task 4: Customer-facing order API routes

**Files:**
- Create: `src/app/api/orders/route.ts`
- Create: `src/app/api/orders/[id]/advance/route.ts`

**Interfaces:**
- Consumes: `createOrder`, `listOrdersForCustomer`, `advanceOrderStatus`, `OrderNotFoundError`, `OrderForbiddenError`, `OrderTerminalStatusError` from `src/lib/orders.ts`; `flavorById` from `src/lib/data.ts` (for item validation).
- Produces: `GET/POST /api/orders`, `PATCH /api/orders/[id]/advance` — consumed by Task 6 (`page.tsx` wiring).

- [ ] **Step 1: Write `POST`/`GET /api/orders`**

`src/app/api/orders/route.ts`:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { flavorById, type FlavorId, type SizeId } from "@/lib/data";
import { createOrder, listOrdersForCustomer } from "@/lib/orders";

interface OrderItemInput {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

function isValidItem(item: unknown): item is OrderItemInput {
  if (typeof item !== "object" || item === null) return false;
  const { flavorId, sizeId, qty } = item as Record<string, unknown>;
  if (typeof flavorId !== "string" || !flavorById[flavorId as FlavorId]) return false;
  if (typeof sizeId !== "string" || !flavorById[flavorId as FlavorId].sizes.some((size) => size.id === sizeId)) {
    return false;
  }
  return typeof qty === "number" && qty > 0 && Number.isInteger(qty);
}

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

  if (endCustomerName === "" || items.length === 0 || !items.every(isValidItem)) {
    return NextResponse.json({ message: "Pedido inválido" }, { status: 400 });
  }

  const order = await createOrder({ customerId: session.user.id, endCustomerName, items });
  return NextResponse.json({ order }, { status: 201 });
}
```

- [ ] **Step 2: Write `PATCH /api/orders/[id]/advance`**

`src/app/api/orders/[id]/advance/route.ts`:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { advanceOrderStatus, OrderForbiddenError, OrderNotFoundError, OrderTerminalStatusError } from "@/lib/orders";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ message: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  try {
    const order = await advanceOrderStatus(id, session.user.id, session.user.role === "admin");
    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof OrderNotFoundError) {
      return NextResponse.json({ message: "Pedido não encontrado" }, { status: 404 });
    }
    if (error instanceof OrderForbiddenError) {
      return NextResponse.json({ message: "Acesso negado" }, { status: 403 });
    }
    if (error instanceof OrderTerminalStatusError) {
      return NextResponse.json({ message: "Pedido já está no status final" }, { status: 400 });
    }
    throw error;
  }
}
```

- [ ] **Step 3: Verify manually**

You need one existing **approved** customer account in your dev DB (sign up via `/` then approve it through the current `/admin` page, or reuse one you already have).

Run:
```bash
curl -s -c cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<approved-customer-email>","password":"<password>"}'

curl -s -b cookies.txt -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"endCustomerName":"Teste Manual","items":[{"flavorId":"laranja","sizeId":"500","qty":2}]}'
```
Expected: second command returns `201` with `{ "order": { "id": "P-104", "customer": "Teste Manual", "items": [...], "total": 27.8, "status": "novo", "createdAt": "..." } }`.

Run: `curl -s -b cookies.txt http://localhost:3000/api/orders`
Expected: `{ "orders": [ { "id": "P-104", ... } ] }` — the order just created.

Run: `curl -s -b cookies.txt -X PATCH http://localhost:3000/api/orders/P-104/advance`
Expected: `{ "order": { ..., "status": "preparo" } }`.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/orders
git commit -m "feat: add customer-facing order API routes"
```

---

## Task 5: Admin order/user/sales API routes

**Files:**
- Create: `src/app/api/admin/orders/route.ts`
- Create: `src/app/api/admin/orders/[id]/status/route.ts`
- Create: `src/app/api/admin/sales-summary/route.ts`
- Create: `src/app/api/admin/users/route.ts`
- Delete: `src/app/api/admin/pending-users/route.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 3); `listAllOrders`, `setOrderStatus`, `getSalesSummary`, `OrderNotFoundError` (Task 2).
- Produces: `GET /api/admin/orders`, `PATCH /api/admin/orders/[id]/status`, `GET /api/admin/sales-summary`, `GET /api/admin/users` — consumed by Task 7–9.

- [ ] **Step 1: `GET /api/admin/orders`**

`src/app/api/admin/orders/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { listAllOrders } from "@/lib/orders";
import { statusFlow, type OrderStatus } from "@/lib/data";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const statusParam = new URL(request.url).searchParams.get("status");
  const status = statusFlow.includes(statusParam as OrderStatus) ? (statusParam as OrderStatus) : undefined;

  const orders = await listAllOrders(status);
  return NextResponse.json({ orders });
}
```

- [ ] **Step 2: `PATCH /api/admin/orders/[id]/status`**

`src/app/api/admin/orders/[id]/status/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { setOrderStatus, OrderNotFoundError } from "@/lib/orders";
import { statusFlow, type OrderStatus } from "@/lib/data";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const body = await request.json();
  const status = body.status;
  if (!statusFlow.includes(status as OrderStatus)) {
    return NextResponse.json({ message: "Status inválido" }, { status: 400 });
  }

  const { id } = await params;
  try {
    const order = await setOrderStatus(id, status as OrderStatus);
    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof OrderNotFoundError) {
      return NextResponse.json({ message: "Pedido não encontrado" }, { status: 404 });
    }
    throw error;
  }
}
```

- [ ] **Step 3: `GET /api/admin/sales-summary`**

`src/app/api/admin/sales-summary/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { getSalesSummary } from "@/lib/orders";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const daysParam = Number(new URL(request.url).searchParams.get("days"));
  const days = [7, 30, 90].includes(daysParam) ? daysParam : 30;

  const summary = await getSalesSummary(days);
  return NextResponse.json({ summary });
}
```

- [ ] **Step 4: `GET /api/admin/users` (replaces `pending-users`)**

Create `src/app/api/admin/users/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const result = await pool.query(
    `select id, name, email, "companyName", "documentType", "documentNumber", phone,
            "zipCode", street, number, neighborhood, city, state, "approvalStatus"
     from "user"
     where role = 'customer'
     order by "createdAt" desc`,
  );

  return NextResponse.json({ users: result.rows });
}
```

Delete `src/app/api/admin/pending-users/route.ts` (fully replaced by the route above — nothing else references it after Task 8).

- [ ] **Step 5: Verify manually**

You need one existing **admin** account (via `scripts/create-admin.ts`).

Run:
```bash
curl -s -c admin-cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<password>"}'

curl -s -b admin-cookies.txt http://localhost:3000/api/admin/orders
curl -s -b admin-cookies.txt "http://localhost:3000/api/admin/sales-summary?days=7"
curl -s -b admin-cookies.txt http://localhost:3000/api/admin/users
```
Expected: all three return `200` with JSON bodies (`{ "orders": [...] }`, `{ "summary": {...} }`, `{ "users": [...] }` including the `P-104` order from Task 4 and its customer).

Run: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/admin/pending-users`
Expected: `404` (route removed).

- [ ] **Step 6: Commit**

```bash
git add src/app/api/admin/orders src/app/api/admin/sales-summary src/app/api/admin/users
git rm src/app/api/admin/pending-users/route.ts
git commit -m "feat: add admin order/sales/user API routes"
```

---

## Task 6: Wire the customer panel to the real API

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/CartSheet.tsx`
- Modify: `src/lib/data.ts:108-139` (remove `initialOrders`)

**Interfaces:**
- Consumes: `GET/POST /api/orders`, `PATCH /api/orders/[id]/advance` (Task 4).

- [ ] **Step 1: Remove the mock array**

Modify `src/lib/data.ts` — delete the `initialOrders` export (lines 108-139) and the `orderTotal`-based examples inside it, but keep `orderTotal`, `statusFlow`, `statusMeta`, and every type (`Order`, `OrderItem`, `OrderStatus`) — those stay in use.

- [ ] **Step 2: Add an error slot to `CartSheet`**

Modify `src/components/CartSheet.tsx` — add an `error` prop and render it the same way `AdminLogin` does:

```ts
interface CartSheetProps {
  cart: Cart;
  total: number;
  error: string | null;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onRemove: (flavorId: FlavorId, sizeId: SizeId) => void;
  onClose: () => void;
  onConfirm: (customer: string) => void;
}
```

```ts
export function CartSheet({ cart, total, error, onIncrement, onDecrement, onRemove, onClose, onConfirm }: CartSheetProps) {
```

Add, right before the "Finalizar pedido" button:

```tsx
{error && <p className="mt-3 text-sm text-red-600">{error}</p>}
```

- [ ] **Step 3: Fetch and post through the API in `page.tsx`**

Modify `src/app/page.tsx`:

```ts
import { useEffect, useMemo, useState } from "react";
import { sizeById, type FlavorId, type Order, type SizeId } from "@/lib/data";
```

`orderTotal` and `statusFlow` are dropped from this import — both are now applied server-side (`src/lib/orders.ts`) instead of in `page.tsx`.

Replace the orders state and add loading/error state:

```ts
const [orders, setOrders] = useState<Order[] | null>(null);
const [ordersError, setOrdersError] = useState<string | null>(null);
const [confirmError, setConfirmError] = useState<string | null>(null);
```

Add a fetch-on-mount effect (after the existing `useState` declarations, before `increment`):

```ts
useEffect(() => {
  if (!session) return;
  fetch("/api/orders")
    .then((response) => response.json())
    .then((data) => setOrders(data.orders))
    .catch(() => setOrdersError("Não foi possível carregar os pedidos."));
}, [session]);
```

Replace `pendingCount`'s dependency on the (now possibly-null) `orders`:

```ts
const pendingCount = useMemo(
  () => (orders ?? []).filter((order) => order.status !== "entregue").length,
  [orders],
);
```

Replace `handleConfirm`:

```ts
const handleConfirm = async (customer: string) => {
  setConfirmError(null);
  const items = entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty }));
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endCustomerName: customer, items }),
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

Replace `advanceStatus`:

```ts
const advanceStatus = async (id: string) => {
  const response = await fetch(`/api/orders/${id}/advance`, { method: "PATCH" });
  if (!response.ok) return;
  const { order } = await response.json();
  setOrders((current) => (current ?? []).map((existing) => (existing.id === id ? order : existing)));
};
```

Update the `OrdersPanel` render to handle the loading state (replace the existing render block):

```tsx
{tab === "novo" ? (
  <NewOrderView cart={cart} onIncrement={increment} onDecrement={decrement} />
) : orders === null ? (
  <p className="px-4 pt-6 text-sm text-brand-ink/70">{ordersError ?? "Carregando pedidos..."}</p>
) : (
  <OrdersPanel orders={orders} onAdvance={advanceStatus} />
)}
```

Update the `CartSheet` usage to pass the new prop:

```tsx
<CartSheet
  cart={cart}
  total={cartTotal}
  error={confirmError}
  onIncrement={increment}
  onDecrement={decrement}
  onRemove={remove}
  onClose={() => setCartOpen(false)}
  onConfirm={handleConfirm}
/>
```

Remove the now-unused `nextOrderNumber` state — the server assigns order numbers now. Keep `sizeById` (still used for `cartTotal`).

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`, open `http://localhost:3000`, log in as an approved customer.

1. Go to "Pedidos" tab → see "Carregando pedidos..." briefly, then the real list (including `P-104` from Task 4's curl test, if you used the same account).
2. Add items, open the cart, type a customer name, confirm → order appears at the top of "Pedidos" and the tab switches automatically.
3. Reload the page → the order is still there (proof it's persisted, not local state).
4. Click "Marcar como Em preparo" on an order → status updates and persists across reload.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx src/components/CartSheet.tsx src/lib/data.ts
git commit -m "feat: persist customer orders through the API instead of local state"
```

---

## Task 7: Admin shell with tabs

**Files:**
- Create: `src/components/admin/AdminTabBar.tsx`
- Modify: `src/app/admin/page.tsx`

**Interfaces:**
- Produces: `type AdminTab = "vendas" | "pedidos" | "cadastros"`, `AdminTabBar({ active, onChange }: { active: AdminTab; onChange: (tab: AdminTab) => void })` — consumed by Tasks 8–10.

- [ ] **Step 1: Write the tab bar**

`src/components/admin/AdminTabBar.tsx`:

```tsx
export type AdminTab = "vendas" | "pedidos" | "cadastros";

const tabs: { id: AdminTab; label: string }[] = [
  { id: "vendas", label: "Vendas" },
  { id: "pedidos", label: "Pedidos" },
  { id: "cadastros", label: "Cadastros" },
];

interface AdminTabBarProps {
  active: AdminTab;
  onChange: (tab: AdminTab) => void;
}

export function AdminTabBar({ active, onChange }: AdminTabBarProps) {
  return (
    <nav className="flex gap-1 rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            active === tab.id ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
```

- [ ] **Step 2: Restructure `AdminDashboard` in `src/app/admin/page.tsx`**

Replace the current `AdminDashboard` function (and its use of `PendingUserCard`/pending-users fetching, which moves to Task 9's `ApprovalsPanel`) with a tab switcher. The file keeps `AdminLogin` and `AccessDenied` untouched.

```tsx
"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AdminTabBar, type AdminTab } from "@/components/admin/AdminTabBar";
import { SalesDashboard } from "@/components/admin/SalesDashboard";
import { AdminOrdersPanel } from "@/components/admin/AdminOrdersPanel";
import { ApprovalsPanel } from "@/components/admin/ApprovalsPanel";

// ...AdminLogin and AccessDenied stay exactly as they are today...

function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>("vendas");

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <p className="font-display text-2xl text-brand-dark">Popy Admin</p>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="text-sm font-semibold text-brand-ink/70"
        >
          Sair
        </button>
      </div>

      <div className="mt-4">
        <AdminTabBar active={tab} onChange={setTab} />
      </div>

      <div className="mt-6">
        {tab === "vendas" && <SalesDashboard />}
        {tab === "pedidos" && <AdminOrdersPanel />}
        {tab === "cadastros" && <ApprovalsPanel />}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-brand-ink/70">Carregando...</p>
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  if (session.user.role !== "admin") {
    return <AccessDenied />;
  }

  return <AdminDashboard />;
}
```

Also delete the `PendingUserCard` function and the `PendingUser` interface from this file — both move into `src/components/admin/ApprovalsPanel.tsx` in Task 9. Until Task 9 exists, this file won't compile; that's expected — Tasks 7, 8, 9 land together before this is runnable. (If executing tasks one at a time with review gates, stub the three new components with `export function X() { return null; }` at the end of this task so the build stays green, then flesh them out in their own tasks.)

- [ ] **Step 3: Create stub components so the build passes**

`src/components/admin/SalesDashboard.tsx`:
```tsx
export function SalesDashboard() {
  return <p className="text-sm text-brand-ink/70">Em construção.</p>;
}
```

`src/components/admin/AdminOrdersPanel.tsx`:
```tsx
export function AdminOrdersPanel() {
  return <p className="text-sm text-brand-ink/70">Em construção.</p>;
}
```

`src/components/admin/ApprovalsPanel.tsx`:
```tsx
export function ApprovalsPanel() {
  return <p className="text-sm text-brand-ink/70">Em construção.</p>;
}
```

- [ ] **Step 4: Verify manually**

Run: `npm run dev`, log in at `/admin` with an admin account.
Expected: page shows "Popy Admin", the 3-tab pill bar, and switches between the three "Em construção." placeholders when clicked.

- [ ] **Step 5: Commit**

```bash
git add src/app/admin/page.tsx src/components/admin
git commit -m "feat: restructure admin page into Vendas/Pedidos/Cadastros tabs"
```

---

## Task 8: Cadastros tab — all users with a status badge

**Files:**
- Modify: `src/components/admin/ApprovalsPanel.tsx`

**Interfaces:**
- Consumes: `GET /api/admin/users`, `POST /api/admin/users/[id]/approve`, `POST /api/admin/users/[id]/reject` (Task 3 & 5).

- [ ] **Step 1: Write the panel**

Replace the stub in `src/components/admin/ApprovalsPanel.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";

type ApprovalStatus = "pending" | "approved" | "rejected";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  companyName: string;
  documentType: "cpf" | "cnpj";
  documentNumber: string;
  phone: string;
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  approvalStatus: ApprovalStatus;
}

const statusBadgeMeta: Record<ApprovalStatus, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "bg-amber-100 text-amber-700" },
  approved: { label: "Aprovado", className: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "Rejeitado", className: "bg-red-100 text-red-700" },
};

function UserCard({
  user,
  onApprove,
  onReject,
}: {
  user: AdminUser;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const badge = statusBadgeMeta[user.approvalStatus];

  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-brand-dark">{user.companyName}</p>
          <p className="text-xs text-brand-ink/70">
            {user.name} · {user.email}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      </div>
      <p className="mt-2 text-xs text-brand-ink/70">
        {user.documentType.toUpperCase()}: {user.documentNumber} · Tel: {user.phone}
      </p>
      <p className="text-xs text-brand-ink/70">
        {user.street}, {user.number} · {user.neighborhood} · {user.city}/{user.state} · CEP {user.zipCode}
      </p>
      <div className="mt-3 flex gap-2">
        {user.approvalStatus !== "approved" && (
          <button
            type="button"
            onClick={() => onApprove(user.id)}
            className="flex-1 rounded-full bg-brand-primary py-2 text-sm font-semibold text-white active:scale-95"
          >
            Aprovar
          </button>
        )}
        {user.approvalStatus !== "rejected" && (
          <button
            type="button"
            onClick={() => onReject(user.id)}
            className="flex-1 rounded-full bg-brand-cream py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
          >
            Rejeitar
          </button>
        )}
      </div>
    </li>
  );
}

export function ApprovalsPanel() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) => response.json())
      .then((data) => setUsers(data.users))
      .catch(() => setError("Não foi possível carregar os cadastros."));
  }, []);

  const updateStatus = async (id: string, status: ApprovalStatus) => {
    await fetch(`/api/admin/users/${id}/${status === "approved" ? "approve" : "reject"}`, { method: "POST" });
    setUsers((current) =>
      current ? current.map((user) => (user.id === id ? { ...user, approvalStatus: status } : user)) : current,
    );
  };

  if (users === null) return <p className="text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>;
  if (users.length === 0) return <p className="text-sm text-brand-ink/70">Nenhum cadastro ainda.</p>;

  return (
    <ul className="space-y-3">
      {users.map((user) => (
        <UserCard
          key={user.id}
          user={user}
          onApprove={(id) => updateStatus(id, "approved")}
          onReject={(id) => updateStatus(id, "rejected")}
        />
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Verify manually**

Run: `npm run dev`, log in at `/admin`, open the "Cadastros" tab.

1. Every signed-up customer appears (not just pending ones), each with a colored status badge.
2. Click "Aprovar" on a pending user → badge switches to "Aprovado" in place, "Aprovar" button disappears, "Rejeitar" stays.
3. Click "Rejeitar" on that same now-approved user → badge switches to "Rejeitado".
4. That user, logging into `/`, sees the "cadastro não aprovado" screen (existing gate in `page.tsx`, unchanged).

- [ ] **Step 3: Commit**

```bash
git add src/components/admin/ApprovalsPanel.tsx
git commit -m "feat: show all users with status badges in Cadastros tab"
```

---

## Task 9: Pedidos tab — order control across all customers

**Files:**
- Modify: `src/components/admin/AdminOrdersPanel.tsx`

**Interfaces:**
- Consumes: `GET /api/admin/orders?status=`, `PATCH /api/admin/orders/[id]/status` (Task 5); `statusFlow`, `statusMeta`, `flavorById`, `sizeById`, type `AdminOrder`-shaped data from `src/lib/data.ts`.

- [ ] **Step 1: Write the panel**

Replace the stub in `src/components/admin/AdminOrdersPanel.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { flavorById, sizeById, statusFlow, statusMeta, type FlavorId, type OrderStatus, type SizeId } from "@/lib/data";

interface AdminOrderItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

interface AdminOrder {
  id: string;
  customer: string;
  companyName: string;
  items: AdminOrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
}

const filters: { id: OrderStatus | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "novo", label: "Novo" },
  { id: "preparo", label: "Em preparo" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
];

export function AdminOrdersPanel() {
  const [filter, setFilter] = useState<OrderStatus | "todos">("todos");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = filter === "todos" ? "" : `?status=${filter}`;
    fetch(`/api/admin/orders${query}`)
      .then((response) => response.json())
      .then((data) => setOrders(data.orders))
      .catch(() => setError("Não foi possível carregar os pedidos."));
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

            <p className="mt-3 border-t border-brand-dark/5 pt-3 font-display text-sm text-brand-dark">
              R$ {order.total.toFixed(2).replace(".", ",")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify manually**

Run: `npm run dev`, log in at `/admin`, open "Pedidos".

1. Every order from every customer appears, each showing the ordering company's name (not just the end-customer name).
2. Change a filter pill (e.g. "Novo") → list re-fetches and shows only matching orders.
3. Change an order's status via the dropdown → badge color updates immediately; reload the page → the change persisted.
4. That same order, viewed by the customer who created it on `/`, shows the updated status too.

- [ ] **Step 3: Commit**

```bash
git add src/components/admin/AdminOrdersPanel.tsx
git commit -m "feat: add cross-customer order control to admin Pedidos tab"
```

---

## Task 10: Vendas tab — sales dashboard

**Files:**
- Modify: `package.json` (add `recharts`)
- Modify: `src/components/admin/SalesDashboard.tsx`

**Interfaces:**
- Consumes: `GET /api/admin/sales-summary?days=` (Task 5); `flavorById`, `statusMeta` from `src/lib/data.ts`; `recharts`'s `ResponsiveContainer`, `LineChart`, `Line`, `XAxis`, `YAxis`, `Tooltip`.

- [ ] **Step 1: Install recharts**

Run: `npm install recharts`
Expected: `package.json` gains a `"recharts": "^..."` dependency; `npm install` exits 0.

- [ ] **Step 2: Write the dashboard**

Replace the stub in `src/components/admin/SalesDashboard.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { flavorById, statusMeta, type FlavorId, type OrderStatus } from "@/lib/data";

interface SalesSummary {
  totalRevenue: number;
  orderCount: number;
  avgTicket: number;
  revenueByDay: { date: string; revenue: number }[];
  topFlavors: { flavorId: FlavorId; qty: number }[];
  statusBreakdown: { status: OrderStatus; count: number }[];
}

const periods = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
];

function formatCurrency(value: number): string {
  return `R$ ${value.toFixed(2).replace(".", ",")}`;
}

function formatChartDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

export function SalesDashboard() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/sales-summary?days=${days}`)
      .then((response) => response.json())
      .then((data) => setSummary(data.summary))
      .catch(() => setError("Não foi possível carregar o resumo de vendas."));
  }, [days]);

  const selectPeriod = (next: number) => {
    setSummary(null);
    setError(null);
    setDays(next);
  };

  return (
    <div>
      <div className="flex gap-2">
        {periods.map((period) => (
          <button
            key={period.days}
            type="button"
            onClick={() => selectPeriod(period.days)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
              days === period.days ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
            }`}
          >
            {period.label}
          </button>
        ))}
      </div>

      {summary === null ? (
        <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Faturamento</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{formatCurrency(summary.totalRevenue)}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Pedidos</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{summary.orderCount}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Ticket médio</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{formatCurrency(summary.avgTicket)}</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <p className="text-sm font-semibold text-brand-dark">Faturamento por dia</p>
            <div className="mt-2 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.revenueByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-dark)" strokeOpacity={0.06} />
                  <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={40} />
                  <Tooltip
                    labelFormatter={(label) => formatChartDate(label as string)}
                    formatter={(value) => formatCurrency(value as number)}
                  />
                  <Line type="monotone" dataKey="revenue" stroke="var(--brand-primary)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {summary.statusBreakdown.map((entry) => (
              <span
                key={entry.status}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: statusMeta[entry.status].color }}
              >
                {statusMeta[entry.status].label}: {entry.count}
              </span>
            ))}
          </div>

          <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <p className="text-sm font-semibold text-brand-dark">Sabores mais vendidos</p>
            <ul className="mt-3 space-y-2">
              {summary.topFlavors.length === 0 && (
                <li className="text-sm text-brand-ink/70">Sem pedidos no período.</li>
              )}
              {summary.topFlavors.map((flavor) => {
                const maxQty = summary.topFlavors[0]?.qty || 1;
                return (
                  <li key={flavor.flavorId}>
                    <div className="flex justify-between text-sm text-brand-ink">
                      <span>{flavorById[flavor.flavorId].name}</span>
                      <span className="font-semibold text-brand-dark">{flavor.qty}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-brand-cream">
                      <div
                        className="h-2 rounded-full bg-brand-primary"
                        style={{ width: `${(flavor.qty / maxQty) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify manually**

Run: `npm run dev`, log in at `/admin`, open "Vendas".

1. KPI cards show non-zero numbers if you've created orders in Task 4/6 (Faturamento, Pedidos, Ticket médio).
2. The line chart renders one point per day for the selected period, including days with no orders (flat at 0).
3. Colored status chips (e.g. "Novo: 1") appear between the chart and the flavor ranking, matching the orders created in that period.
4. "Sabores mais vendidos" lists the flavor(s) you've ordered, with a proportional bar.
5. Switching between 7/30/90 dias re-fetches and updates all sections (KPIs, chart, status chips, flavor ranking).

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/components/admin/SalesDashboard.tsx
git commit -m "feat: add sales dashboard with recharts to admin Vendas tab"
```

---

## Task 11: End-to-end pass

**Files:** none (verification only).

- [ ] **Step 1: Full manual run-through**

Run: `npm run dev`. With a fresh browser session:

1. Sign up a brand-new company account at `/` → lands on "cadastro em análise".
2. Log in at `/admin` as an admin → "Cadastros" tab shows the new signup with a "Pendente" badge.
3. Approve it → badge flips to "Aprovado".
4. Log back in as that customer at `/` → now sees the ordering panel (gate passed).
5. Place an order → appears in that customer's "Pedidos" tab.
6. Back in `/admin` → "Pedidos" tab shows the same order with the company's name; "Vendas" tab's KPIs and chart reflect it (use the 7-day filter).
7. Reject a different pending signup from "Cadastros" → that user, logging into `/`, sees "cadastro não aprovado".
8. `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/admin/orders` (no cookie) → `403`.

Expected: every step above matches, with no console errors in the browser dev tools during the whole run.

- [ ] **Step 2: Clean up test artifacts**

Remove `cookies.txt`/`admin-cookies.txt` created during earlier curl verification steps if they were saved inside the repo directory:

Run: `rm -f cookies.txt admin-cookies.txt`

No commit needed for this task — it's verification only.
