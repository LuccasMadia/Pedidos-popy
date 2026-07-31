# Cadastro B2B com aprovação manual de clientes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expandir o cadastro de clientes com dados de empresa (CPF/CNPJ, nome da empresa, telefone, endereço) e confirmação de senha, fazer todo cadastro novo nascer `pending`, e adicionar uma rota `/admin` onde o dono aprova ou rejeita cadastros.

**Architecture:** Os campos novos entram na própria tabela `user` do better-auth via `user.additionalFields`. `/admin` é uma página client-side independente com seu próprio gate de sessão (`role === "admin"`), consumindo três Route Handlers novos (`/api/admin/pending-users`, `.../approve`, `.../reject`) que usam um `pg.Pool` compartilhado para ler/escrever direto na tabela `user`. Um script (`scripts/create-admin.ts`) cria a primeira conta admin fora do fluxo público de cadastro.

**Tech Stack:** Next.js 16 (App Router), React 19, better-auth 1.6.x (com `additionalFields` e o client plugin `inferAdditionalFields`), `pg`, Supabase Postgres, `tsx` (rodar o script de bootstrap), Tailwind CSS 4.

## Global Constraints

- Sem tabela nova — os campos de empresa/aprovação vivem em `user.additionalFields`.
- `role` e `approvalStatus` são `input: false` no schema do better-auth — nunca podem vir do corpo de uma requisição de cadastro pública; só o script de bootstrap e as rotas `/api/admin/*` os alteram.
- Sem validação de dígito verificador de CPF/CNPJ — só checagem de quantidade de dígitos (11 para CPF, 14 para CNPJ).
- Sem busca automática de CEP, sem notificação por email, sem listagem de aprovados/rejeitados no admin — só a fila de pendentes.
- Todas as rotas `/api/admin/*` verificam `session.user.role === "admin"` no servidor antes de ler ou escrever qualquer coisa.
- Isso é um incremento sobre `docs/superpowers/plans/2026-07-31-login-better-auth.md`, já implementado nesta mesma branch (`feature/login-better-auth`) — os arquivos `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/components/AuthScreen.tsx` e `src/app/page.tsx` já existem e serão modificados, não criados do zero.

---

### Task 1: Schema de empresa/aprovação + pool compartilhado + migração

**Files:**
- Create: `src/lib/db.ts`
- Modify: `src/lib/auth.ts` (arquivo inteiro, reescrito)

**Interfaces:**
- Produces: `pool` (instância `pg.Pool`, exportada de `src/lib/db.ts`) — consumida por `src/lib/auth.ts` (Task 1) e pelas rotas admin (Task 4). `auth` (instância `betterAuth` com os campos novos) — consumida por `src/lib/auth-client.ts` (Task 2), `scripts/create-admin.ts` (Task 6) e as rotas admin (Task 4).

- [ ] **Step 1: Criar `src/lib/db.ts`**

```ts
import { Pool } from "pg";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
```

- [ ] **Step 2: Reescrever `src/lib/auth.ts`**

```ts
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
```

- [ ] **Step 3: Apagar as contas de teste criadas durante a verificação do login básico**

As duas contas de teste (`teste.claude@example.com`, `teste.claude2@example.com`) não têm valor nas novas colunas obrigatórias. As próximas colunas serão criadas como `NOT NULL` sem default no banco — isso falha se a tabela `user` já tiver linhas. Apague essas linhas antes de migrar:

Run:

```bash
node --env-file=.env.local -e "
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.query(\"delete from \\\"user\\\" where email in ('teste.claude@example.com', 'teste.claude2@example.com')\")
  .then((r) => { console.log('deleted rows:', r.rowCount); return pool.end(); })
  .catch((e) => { console.error(e); process.exit(1); });
"
```

Expected: `deleted rows: 2` (ou `1`/`0` se você já tiver limpado antes — confirme rodando `select count(*) from "user";` no SQL editor do Supabase e vendo `0`).

- [ ] **Step 4: Gerar e aplicar a migração das novas colunas**

Run: `npx @better-auth/cli generate --yes`

Expected: gera um novo arquivo em `better-auth_migrations/` só com `alter table "user" add column ...` para os 9 campos novos (a CLI não recria `role`/`session`/`account`/`verification`, só adiciona o que mudou em `user`).

Run: `npx @better-auth/cli migrate --yes`

Expected: `🚀 migration was completed successfully!`

- [ ] **Step 5: Confirmar as colunas no Supabase**

No SQL editor do Supabase:

```sql
select column_name from information_schema.columns where table_name = 'user' order by column_name;
```

Expected: lista inclui `role`, `approvalStatus`, `companyName`, `documentType`, `documentNumber`, `phone`, `zipCode`, `street`, `number`, `neighborhood`, `city`, `state`.

- [ ] **Step 6: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 7: Commit**

```bash
git add src/lib/db.ts src/lib/auth.ts better-auth_migrations/
git commit -m "feat: add company/approval fields to the user schema"
```

---

### Task 2: Cliente com additionalFields tipados

**Files:**
- Modify: `src/lib/auth-client.ts` (arquivo inteiro, reescrito)

**Interfaces:**
- Consumes: `auth` de `src/lib/auth.ts` (Task 1, só como tipo — `import type`)
- Produces: `authClient` (agora com `signUp.email` aceitando os campos novos, e `useSession()` retornando `session.user.role`/`session.user.approvalStatus` tipados) — consumido por `AuthScreen` (Task 3), `page.tsx` (Task 5) e `src/app/admin/page.tsx` (Task 7).

- [ ] **Step 1: Reescrever `src/lib/auth-client.ts`**

```ts
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "@/lib/auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>()],
});
```

- [ ] **Step 2: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/lib/auth-client.ts
git commit -m "feat: type the auth client with the company/approval additional fields"
```

---

### Task 3: Formulário de cadastro expandido (`AuthScreen`)

**Files:**
- Modify: `src/components/AuthScreen.tsx` (arquivo inteiro, reescrito)

**Interfaces:**
- Consumes: `authClient` de `src/lib/auth-client.ts` (Task 2) — `authClient.signIn.email({ email, password })`, `authClient.signUp.email({ email, password, name, companyName, documentType, documentNumber, phone, zipCode, street, number, neighborhood, city, state })`.
- Produces: `AuthScreen` (mesmo componente sem props) — consumido por `page.tsx` (já existente).

- [ ] **Step 1: Reescrever `src/components/AuthScreen.tsx`**

```tsx
"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

type Mode = "signin" | "signup";
type DocumentType = "cpf" | "cnpj";

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [documentType, setDocumentType] = useState<DocumentType>("cnpj");
  const [documentNumber, setDocumentNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit =
    email.trim() !== "" &&
    password.trim() !== "" &&
    (mode === "signin" ||
      (name.trim() !== "" &&
        confirmPassword.trim() !== "" &&
        companyName.trim() !== "" &&
        documentNumber.trim() !== "" &&
        phone.trim() !== "" &&
        zipCode.trim() !== "" &&
        street.trim() !== "" &&
        number.trim() !== "" &&
        neighborhood.trim() !== "" &&
        city.trim() !== "" &&
        state.trim() !== ""));

  const handleSubmit = async () => {
    setError(null);

    if (mode === "signup") {
      if (password !== confirmPassword) {
        setError("As senhas não coincidem.");
        return;
      }

      const digits = documentNumber.replace(/\D/g, "");
      const expectedLength = documentType === "cpf" ? 11 : 14;
      if (digits.length !== expectedLength) {
        setError(documentType === "cpf" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos.");
        return;
      }
    }

    setLoading(true);

    const result =
      mode === "signin"
        ? await authClient.signIn.email({ email: email.trim(), password })
        : await authClient.signUp.email({
            email: email.trim(),
            password,
            name: name.trim(),
            companyName: companyName.trim(),
            documentType,
            documentNumber: documentNumber.replace(/\D/g, ""),
            phone: phone.trim(),
            zipCode: zipCode.trim(),
            street: street.trim(),
            number: number.trim(),
            neighborhood: neighborhood.trim(),
            city: city.trim(),
            state: state.trim(),
          });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary";
  const labelClass = "text-xs font-semibold text-brand-ink";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
      <p className="font-display text-2xl text-brand-dark">Popy</p>
      <p className="mt-1 text-sm text-brand-ink/70">
        {mode === "signin" ? "Entre para fazer seu pedido" : "Crie sua conta para pedir no atacado"}
      </p>

      <div className="mt-6 flex rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            mode === "signin" ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            mode === "signup" ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          Criar conta
        </button>
      </div>

      <div className="mt-6 space-y-3">
        {mode === "signup" && (
          <div>
            <label className={labelClass} htmlFor="auth-name">
              Nome (pessoa de contato)
            </label>
            <input
              id="auth-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome"
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label className={labelClass} htmlFor="auth-email">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="seu@email.com"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="auth-password">
            Senha
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className={inputClass}
          />
        </div>

        {mode === "signup" && (
          <>
            <div>
              <label className={labelClass} htmlFor="auth-confirm-password">
                Confirmar senha
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/50">Dados da empresa</p>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-company-name">
                Nome da empresa
              </label>
              <input
                id="auth-company-name"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                placeholder="Razão social ou nome fantasia"
                className={inputClass}
              />
            </div>

            <div className="flex rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
              <button
                type="button"
                onClick={() => setDocumentType("cnpj")}
                className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
                  documentType === "cnpj" ? "bg-brand-primary text-white" : "text-brand-ink/70"
                }`}
              >
                CNPJ
              </button>
              <button
                type="button"
                onClick={() => setDocumentType("cpf")}
                className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
                  documentType === "cpf" ? "bg-brand-primary text-white" : "text-brand-ink/70"
                }`}
              >
                CPF
              </button>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-document-number">
                Número do {documentType === "cpf" ? "CPF" : "CNPJ"}
              </label>
              <input
                id="auth-document-number"
                value={documentNumber}
                onChange={(event) => setDocumentNumber(event.target.value)}
                placeholder="Somente números"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-phone">
                Telefone
              </label>
              <input
                id="auth-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="(00) 00000-0000"
                className={inputClass}
              />
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/50">Endereço</p>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-zip-code">
                CEP
              </label>
              <input
                id="auth-zip-code"
                value={zipCode}
                onChange={(event) => setZipCode(event.target.value)}
                placeholder="00000-000"
                className={inputClass}
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-[3]">
                <label className={labelClass} htmlFor="auth-street">
                  Rua
                </label>
                <input
                  id="auth-street"
                  value={street}
                  onChange={(event) => setStreet(event.target.value)}
                  placeholder="Nome da rua"
                  className={inputClass}
                />
              </div>
              <div className="flex-1">
                <label className={labelClass} htmlFor="auth-number">
                  Número
                </label>
                <input
                  id="auth-number"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="123"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-neighborhood">
                Bairro
              </label>
              <input
                id="auth-neighborhood"
                value={neighborhood}
                onChange={(event) => setNeighborhood(event.target.value)}
                placeholder="Bairro"
                className={inputClass}
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-[3]">
                <label className={labelClass} htmlFor="auth-city">
                  Cidade
                </label>
                <input
                  id="auth-city"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="Cidade"
                  className={inputClass}
                />
              </div>
              <div className="flex-1">
                <label className={labelClass} htmlFor="auth-state">
                  UF
                </label>
                <input
                  id="auth-state"
                  value={state}
                  onChange={(event) => setState(event.target.value.toUpperCase())}
                  placeholder="SP"
                  maxLength={2}
                  className={inputClass}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <button
        type="button"
        disabled={!canSubmit || loading}
        onClick={handleSubmit}
        className="mt-5 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {loading ? (mode === "signin" ? "Entrando..." : "Criando conta...") : mode === "signin" ? "Entrar" : "Criar conta"}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros. Se `authClient.signUp.email` reclamar de propriedades desconhecidas (`companyName`, `documentType`, etc.), confirme que a Task 2 (client com `inferAdditionalFields`) foi aplicada antes desta.

- [ ] **Step 3: Testar o cadastro via UI**

Run: `npm run dev` (se não estiver rodando)

No navegador, em `http://localhost:3000`, teste:
1. Alternar pra "Criar conta" → todos os campos novos aparecem.
2. Preencher tudo, mas com senha e confirmação diferentes → erro "As senhas não coincidem." aparece, nenhuma requisição é feita (sem loading).
3. Corrigir a confirmação, preencher CNPJ com poucos dígitos (ex: "123") → erro "CNPJ deve ter 14 dígitos."
4. Preencher um CNPJ de 14 dígitos e todos os outros campos → conta criada com sucesso (nesse ponto ainda vai cair direto no painel, já que o gate de aprovação só entra na Task 5 — isso é esperado nesta task).

- [ ] **Step 4: Commit**

```bash
git add src/components/AuthScreen.tsx
git commit -m "feat: expand signup form with company data and password confirmation"
```

---

### Task 4: Rotas de API para aprovar/rejeitar cadastros

**Files:**
- Create: `src/app/api/admin/pending-users/route.ts`
- Create: `src/app/api/admin/users/[id]/approve/route.ts`
- Create: `src/app/api/admin/users/[id]/reject/route.ts`

**Interfaces:**
- Consumes: `auth` de `src/lib/auth.ts` (Task 1), `pool` de `src/lib/db.ts` (Task 1)
- Produces: `GET /api/admin/pending-users` → `{ users: Array<{ id, name, email, companyName, documentType, documentNumber, phone, zipCode, street, number, neighborhood, city, state }> }`. `POST /api/admin/users/:id/approve` e `.../reject` → `{ success: true }`. Todas retornam `403 { message: string }` sem sessão admin. Consumidos por `src/app/admin/page.tsx` (Task 7).

- [ ] **Step 1: Criar `src/app/api/admin/pending-users/route.ts`**

```ts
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
```

- [ ] **Step 2: Criar `src/app/api/admin/users/[id]/approve/route.ts`**

```ts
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
```

- [ ] **Step 3: Criar `src/app/api/admin/users/[id]/reject/route.ts`**

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ message: "Acesso negado" }, { status: 403 });
  }

  const { id } = await params;
  await pool.query(`update "user" set "approvalStatus" = 'rejected' where id = $1`, [id]);

  return NextResponse.json({ success: true });
}
```

- [ ] **Step 4: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 5: Testar as rotas via curl (sem sessão admin ainda — só o 403 é validável nesta task)**

Run: `curl -s -i http://localhost:3000/api/admin/pending-users`

Expected: `HTTP/1.1 403` e corpo `{"message":"Acesso negado"}`. O teste com sessão admin de verdade acontece na Task 6, depois do script de bootstrap.

- [ ] **Step 6: Commit**

```bash
git add "src/app/api/admin/pending-users/route.ts" "src/app/api/admin/users/[id]/approve/route.ts" "src/app/api/admin/users/[id]/reject/route.ts"
git commit -m "feat: add admin API routes to list and approve/reject pending users"
```

---

### Task 5: Gate de aprovação em `page.tsx`

**Files:**
- Modify: `src/app/page.tsx:99-109` (bloco dos early-returns de `isPending`/`!session`)

**Interfaces:**
- Consumes: `session.user.role`, `session.user.approvalStatus` (tipados desde a Task 2 via `inferAdditionalFields`)
- Produces: nenhuma nova — só amplia o gate já existente.

- [ ] **Step 1: Adicionar as telas de status logo após o `if (!session)` existente**

Troque:

```ts
  if (!session) {
    return <AuthScreen />;
  }
```

por:

```ts
  if (!session) {
    return <AuthScreen />;
  }

  if (session.user.role !== "admin" && session.user.approvalStatus === "pending") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-2xl text-brand-dark">Popy</p>
        <p className="mt-3 text-sm text-brand-ink/70">
          Seu cadastro está em análise. Assim que for aprovado, você poderá fazer pedidos.
        </p>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="mt-6 rounded-full bg-brand-cream px-5 py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
        >
          Sair
        </button>
      </div>
    );
  }

  if (session.user.role !== "admin" && session.user.approvalStatus === "rejected") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-2xl text-brand-dark">Popy</p>
        <p className="mt-3 text-sm text-brand-ink/70">Seu cadastro não foi aprovado.</p>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="mt-6 rounded-full bg-brand-cream px-5 py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
        >
          Sair
        </button>
      </div>
    );
  }
```

- [ ] **Step 2: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: gate the order panel on customer approval status"
```

---

### Task 6: Script de bootstrap da primeira conta admin

**Files:**
- Create: `scripts/create-admin.ts`
- Modify: `package.json` (via `npm install -D tsx`)

**Interfaces:**
- Consumes: `auth` de `src/lib/auth.ts` (Task 1), `pool` de `src/lib/db.ts` (Task 1)
- Produces: uma linha na tabela `user` com `role = 'admin'` e `approvalStatus = 'approved'` — consumida manualmente por você ao logar em `/admin` (Task 7).

- [ ] **Step 1: Instalar `tsx`**

Run: `npm install -D tsx`

- [ ] **Step 2: Criar `scripts/create-admin.ts`**

Os campos de empresa (`companyName`, `documentType`, etc.) são `required: true` no schema, então `signUpEmail` exige algum valor pra eles mesmo para a conta admin — preenchemos com placeholders óbvios, já que não têm significado real para o admin:

```ts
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
```

- [ ] **Step 3: Rodar o script**

Run: `npx tsx scripts/create-admin.ts admin@popy.com "SenhaForte123" "Admin Popy"`

(Substitua o email/senha pelos que você realmente vai usar.)

Expected: `Conta admin criada: admin@popy.com`

- [ ] **Step 4: Confirmar no Supabase**

```sql
select email, role, "approvalStatus" from "user" where email = 'admin@popy.com';
```

Expected: `role = admin`, `approvalStatus = approved`.

- [ ] **Step 5: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json scripts/create-admin.ts
git commit -m "chore: add bootstrap script for the first admin account"
```

---

### Task 7: Página `/admin` (login, acesso negado, fila de aprovação)

**Files:**
- Create: `src/app/admin/page.tsx`

**Interfaces:**
- Consumes: `authClient` (Task 2) — `useSession`, `signIn.email`, `signOut`; endpoints da Task 4 (`GET /api/admin/pending-users`, `POST /api/admin/users/:id/approve`, `.../reject`).
- Produces: nenhuma — página final, ponta do fluxo admin.

- [ ] **Step 1: Criar `src/app/admin/page.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

interface PendingUser {
  id: string;
  name: string;
  email: string;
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

function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    const result = await authClient.signIn.email({ email: email.trim(), password });
    setLoading(false);
    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-brand-dark">Popy Admin</p>
      <p className="mt-1 text-sm text-brand-ink/70">Entre com sua conta de administrador</p>

      <div className="mt-6 space-y-3">
        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="admin-email">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="admin-password">
            Senha
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <button
        type="button"
        disabled={loading || email.trim() === "" || password.trim() === ""}
        onClick={handleSubmit}
        className="mt-5 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {loading ? "Entrando..." : "Entrar"}
      </button>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-2xl text-brand-dark">Acesso negado</p>
      <p className="mt-2 text-sm text-brand-ink/70">Essa conta não tem permissão de administrador.</p>
      <button
        type="button"
        onClick={() => authClient.signOut()}
        className="mt-6 rounded-full bg-brand-cream px-5 py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
      >
        Sair
      </button>
    </div>
  );
}

function PendingUserCard({
  user,
  onApprove,
  onReject,
}: {
  user: PendingUser;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
      <p className="font-display text-base text-brand-dark">{user.companyName}</p>
      <p className="text-xs text-brand-ink/70">
        {user.name} · {user.email}
      </p>
      <p className="mt-2 text-xs text-brand-ink/70">
        {user.documentType.toUpperCase()}: {user.documentNumber} · Tel: {user.phone}
      </p>
      <p className="text-xs text-brand-ink/70">
        {user.street}, {user.number} · {user.neighborhood} · {user.city}/{user.state} · CEP {user.zipCode}
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onApprove(user.id)}
          className="flex-1 rounded-full bg-brand-primary py-2 text-sm font-semibold text-white active:scale-95"
        >
          Aprovar
        </button>
        <button
          type="button"
          onClick={() => onReject(user.id)}
          className="flex-1 rounded-full bg-brand-cream py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
        >
          Rejeitar
        </button>
      </div>
    </li>
  );
}

function AdminDashboard() {
  const [users, setUsers] = useState<PendingUser[] | null>(null);

  useEffect(() => {
    fetch("/api/admin/pending-users")
      .then((response) => response.json())
      .then((data) => setUsers(data.users));
  }, []);

  const handleApprove = async (id: string) => {
    await fetch(`/api/admin/users/${id}/approve`, { method: "POST" });
    setUsers((current) => (current ? current.filter((user) => user.id !== id) : current));
  };

  const handleReject = async (id: string) => {
    await fetch(`/api/admin/users/${id}/reject`, { method: "POST" });
    setUsers((current) => (current ? current.filter((user) => user.id !== id) : current));
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <p className="font-display text-2xl text-brand-dark">Cadastros pendentes</p>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="text-sm font-semibold text-brand-ink/70"
        >
          Sair
        </button>
      </div>

      {users === null && <p className="mt-6 text-sm text-brand-ink/70">Carregando...</p>}
      {users !== null && users.length === 0 && (
        <p className="mt-6 text-sm text-brand-ink/70">Nenhum cadastro pendente.</p>
      )}

      <ul className="mt-4 space-y-3">
        {users?.map((user) => (
          <PendingUserCard key={user.id} user={user} onApprove={handleApprove} onReject={handleReject} />
        ))}
      </ul>
    </div>
  );
}

export default function AdminPage() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-brand-ink/70">Carregando...</p>
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  if (session.user.role !== "admin") {
    return <AccessDenied />;
  }

  return <AdminDashboard />;
}
```

- [ ] **Step 2: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros.

- [ ] **Step 3: Testar o fluxo completo manualmente**

Run: `npm run dev` (se não estiver rodando)

1. Acesse `http://localhost:3000/admin` sem estar logado → formulário de login de admin (sem toggle de cadastro).
2. Logue com uma conta `customer` comum (crie uma pelo `/` se precisar) → "Acesso negado".
3. Saia e logue com a conta criada no script de bootstrap (Task 6) → lista de cadastros pendentes aparece.
4. Crie um novo cadastro de cliente em `/` (outra aba/janela anônima) → volte em `/admin` e recarregue → o novo cadastro aparece na lista com todos os dados (empresa, documento, telefone, endereço).
5. Clique em "Aprovar" nesse cadastro → ele some da lista. Logue com essa conta de cliente em `/` → painel de pedidos aparece normalmente.
6. Crie outro cadastro novo, clique em "Rejeitar" → logue com essa conta em `/` → tela "Seu cadastro não foi aprovado." aparece.
7. Com a conta rejeitada ou pendente, clique no botão "Sair" dessas telas → volta pro login em `/`.

- [ ] **Step 4: Commit**

```bash
git add src/app/admin/page.tsx
git commit -m "feat: add /admin page with login, access gate, and approval queue"
```

---

## Self-Review Notes

- **Spec coverage:** modelo de dados → Task 1; formulário de cadastro (confirmar senha, CPF/CNPJ, empresa, endereço, telefone) → Task 3; gate de aprovação em `/` → Task 5; rota `/admin` (login, acesso negado, fila) → Task 7; endpoints admin → Task 4; bootstrap do admin → Task 6. Todos os 8 itens da seção "Testando" da spec são cobertos pelos passos manuais das Tasks 3, 4, 6 e 7.
- **Placeholder scan:** nenhum "TBD"/"depois eu ajusto" — todo código é completo, incluindo o ajuste do `signUpEmail` na Task 6 (o primeiro rascunho do body foi corrigido no mesmo step antes de virar instrução final).
- **Consistência de tipos:** `PendingUser` (Task 7) espelha exatamente as colunas retornadas pelo `select` da Task 4 (`id, name, email, companyName, documentType, documentNumber, phone, zipCode, street, number, neighborhood, city, state`). `session.user.role`/`session.user.approvalStatus` usados em `page.tsx` (Task 5) e `admin/page.tsx` (Task 7) vêm do mesmo `additionalFields` definido em `auth.ts` (Task 1) e tipado no client via `inferAdditionalFields` (Task 2) — mesmos nomes (`role`, `approvalStatus`) em todos os pontos de uso.
- **Ordem de dependência:** Task 1 (schema/DB) → Task 2 (client tipado) → Task 3 (formulário, depende do client) → Task 4 (rotas admin, depende só do schema) → Task 5 (gate, depende do client tipado) → Task 6 (bootstrap, depende do schema) → Task 7 (página admin, depende das rotas da Task 4 e do bootstrap da Task 6 pra testar de ponta a ponta).
