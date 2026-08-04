import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const { id } = await params;
  await pool.query(`update "user" set "approvalStatus" = 'approved' where id = $1`, [id]);

  return NextResponse.json({ success: true });
}
