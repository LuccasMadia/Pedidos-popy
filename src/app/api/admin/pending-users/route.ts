import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ message: "Acesso negado" }, { status: 403 });
  }

  const result = await pool.query(
    `select id, name, email, "companyName", "documentType", "documentNumber", phone,
            "zipCode", street, number, neighborhood, city, state
     from "user"
     where "approvalStatus" = 'pending'
     order by "createdAt" asc`,
  );

  return NextResponse.json({ users: result.rows });
}
