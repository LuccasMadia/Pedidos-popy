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
