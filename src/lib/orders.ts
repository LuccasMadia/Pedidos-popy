import { pool } from "@/lib/db";
import type { Pool, PoolClient } from "pg";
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

export class OrderNotFoundError extends Error {}
export class OrderForbiddenError extends Error {}
export class OrderTerminalStatusError extends Error {}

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

export async function deliverOrder(
  orderId: string,
  items: { flavorId: FlavorId; sizeId: SizeId; qty: number }[],
): Promise<Order> {
  const total = orderTotal(items);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`delete from order_item where order_id = $1`, [orderId]);
    const { rows } = await client.query<OrderRow>(
      `update "order" set status = 'entregue', total = $2, updated_at = now() where id = $1
       returning id, end_customer_name, status, total, created_at, source,
                 delivery_zip_code, delivery_street, delivery_number, delivery_neighborhood, delivery_city, delivery_state`,
      [orderId, total],
    );
    const row = rows[0];
    if (!row) throw new OrderNotFoundError();
    for (const item of items) {
      const price = sizeById(item.flavorId, item.sizeId).price;
      await client.query(
        `insert into order_item (order_id, flavor_id, size_id, qty, unit_price) values ($1, $2, $3, $4, $5)`,
        [orderId, item.flavorId, item.sizeId, item.qty, price],
      );
    }
    await client.query("COMMIT");
    return toOrder(row, items);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
