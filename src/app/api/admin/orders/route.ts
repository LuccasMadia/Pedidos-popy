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
