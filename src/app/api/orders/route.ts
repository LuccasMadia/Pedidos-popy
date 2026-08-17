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
