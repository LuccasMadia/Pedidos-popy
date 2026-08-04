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
