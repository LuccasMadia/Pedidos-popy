import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

export async function requireAdmin(
  request: Request,
): Promise<{ session: Session; response: null } | { session: null; response: NextResponse }> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return { session: null, response: NextResponse.json({ message: "Acesso negado" }, { status: 403 }) };
  }
  return { session, response: null };
}
