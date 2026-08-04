import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

export async function GET(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const result = await pool.query(
    `select id, name, email, "companyName", "documentType", "documentNumber", phone,
            "zipCode", street, number, neighborhood, city, state, "approvalStatus"
     from "user"
     where role = 'customer'
     order by "createdAt" desc`,
  );

  return NextResponse.json({ users: result.rows });
}
