import { betterAuth } from "better-auth";
import { pool } from "@/lib/db";

export const auth = betterAuth({
  database: pool,
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: ["customer", "admin"] as const,
        input: false,
        defaultValue: "customer",
      },
      approvalStatus: {
        type: ["pending", "approved", "rejected"] as const,
        input: false,
        defaultValue: "pending",
      },
      companyName: {
        type: "string",
        required: true,
      },
      documentType: {
        type: ["cpf", "cnpj"] as const,
        required: true,
      },
      documentNumber: {
        type: "string",
        required: true,
      },
      phone: {
        type: "string",
        required: true,
      },
      zipCode: {
        type: "string",
        required: true,
      },
      street: {
        type: "string",
        required: true,
      },
      number: {
        type: "string",
        required: true,
      },
      neighborhood: {
        type: "string",
        required: true,
      },
      city: {
        type: "string",
        required: true,
      },
      state: {
        type: "string",
        required: true,
      },
    },
  },
});
