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
