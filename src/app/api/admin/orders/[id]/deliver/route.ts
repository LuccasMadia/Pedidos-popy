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
