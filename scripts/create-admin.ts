import { auth } from "../src/lib/auth";
import { pool } from "../src/lib/db";

async function main() {
  const [, , email, password, name] = process.argv;

  if (!email || !password || !name) {
    console.error("Uso: npx tsx scripts/create-admin.ts <email> <senha> <nome>");
    process.exit(1);
  }

  await auth.api.signUpEmail({
    body: {
      email,
      password,
      name,
      companyName: "Popy (admin)",
      documentType: "cnpj",
      documentNumber: "00000000000000",
      phone: "0000000000",
      zipCode: "00000000",
      street: "-",
      number: "-",
      neighborhood: "-",
      city: "-",
      state: "-",
    },
  });

  await pool.query(`update "user" set role = 'admin', "approvalStatus" = 'approved' where email = $1`, [email]);

  console.log(`Conta admin criada: ${email}`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
