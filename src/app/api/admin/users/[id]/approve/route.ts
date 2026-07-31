import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ message: "Acesso negado" }, { status: 403 });
  }

  const { id } = await params;
  await pool.query(`update "user" set "approvalStatus" = 'approved' where id = $1`, [id]);

  return NextResponse.json({ success: true });
}
