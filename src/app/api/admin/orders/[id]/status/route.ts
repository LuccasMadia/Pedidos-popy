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
