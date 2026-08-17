import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { commitProductionBatch, getProductionPreview } from "@/lib/orders";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const report = await getProductionPreview();
  return NextResponse.json({ report });
}

export async function POST(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const report = await commitProductionBatch();
  return NextResponse.json({ report });
}
