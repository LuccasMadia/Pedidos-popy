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
