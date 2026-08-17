import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { pool } from "@/lib/db";

interface UserUpdateInput {
  name: string;
  companyName: string;
  documentType: "cpf" | "cnpj";
  documentNumber: string;
  phone: string;
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}

function isValidUpdate(body: unknown): body is UserUpdateInput {
  if (typeof body !== "object" || body === null) return false;
  const { name, companyName, documentType, documentNumber, phone, zipCode, street, number, neighborhood, city, state } =
    body as Record<string, unknown>;
  if (documentType !== "cpf" && documentType !== "cnpj") return false;
  return [name, companyName, documentNumber, phone, zipCode, street, number, neighborhood, city, state].every(
    (value) => typeof value === "string" && value.trim() !== "",
  );
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const body = await request.json();
  if (!isValidUpdate(body)) {
    return NextResponse.json({ message: "Dados inválidos" }, { status: 400 });
  }

  const documentDigits = body.documentNumber.replace(/\D/g, "");
  const expectedLength = body.documentType === "cpf" ? 11 : 14;
  if (documentDigits.length !== expectedLength) {
    return NextResponse.json(
      { message: body.documentType === "cpf" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const { rows } = await pool.query(
    `update "user" set
       name = $2, "companyName" = $3, "documentType" = $4, "documentNumber" = $5,
       phone = $6, "zipCode" = $7, street = $8, number = $9, neighborhood = $10,
       city = $11, state = $12
     where id = $1 and role = 'customer'
     returning id, name, email, "companyName", "documentType", "documentNumber", phone,
               "zipCode", street, number, neighborhood, city, state, "approvalStatus"`,
    [
      id,
      body.name.trim(),
      body.companyName.trim(),
      body.documentType,
      documentDigits,
      body.phone.trim(),
      body.zipCode.trim(),
      body.street.trim(),
      body.number.trim(),
      body.neighborhood.trim(),
      body.city.trim(),
      body.state.trim(),
    ],
  );

  const user = rows[0];
  if (!user) {
    return NextResponse.json({ message: "Cadastro não encontrado" }, { status: 404 });
  }

  return NextResponse.json({ user });
}
