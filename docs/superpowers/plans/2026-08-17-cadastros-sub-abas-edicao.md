# Cadastros Sub-Tabs and Active-Registration Editing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the admin "Cadastros" tab into two sub-tabs (Solicitações / Cadastros), relabel approved registrations as "Ativo", and let the admin edit an active registration's data (everything but email) through a modal.

**Architecture:** No schema changes — only a new `PATCH /api/admin/users/[id]` route alongside the existing `[id]/approve`/`[id]/reject` routes, a client-side sub-tab filter added to the existing `ApprovalsPanel.tsx` (still backed by the single `GET /api/admin/users` call), and a new `AdminEditUserForm` modal mirroring the signup form's fields/validation from `AuthScreen.tsx`.

**Tech Stack:** Next.js App Router route handlers, `pg` (raw SQL via `src/lib/db.ts`'s `pool`), Tailwind v4. No new dependencies.

**Testing note:** This project has no automated test runner. Every task ends in a manual verification step (curl and/or browser), matching the existing convention.

## Global Constraints

- No ORM — every query goes through `pool.query`/`pool.connect()`.
- Admin routes go through `requireAdmin(request)` from `src/lib/require-admin.ts`.
- `PATCH /api/admin/users/[id]` only ever updates rows where `role = 'customer'` — it must never let an admin account be edited through this route.
- Email is never editable through this route or form — it's the better-auth login credential, out of scope entirely.
- `documentNumber` validation matches `AuthScreen.tsx`'s existing rule exactly: digits-only comparison, 11 digits for `cpf`, 14 for `cnpj`, same error message wording (`"CPF deve ter 11 dígitos."` / `"CNPJ deve ter 14 dígitos."`).
- The "Desativar" action in the Cadastros (Ativos) sub-tab is the same underlying action as "Rejeitar" in Solicitações (`POST /api/admin/users/[id]/reject`, unchanged) — only the button label differs by sub-tab.

---

## Task 1: `PATCH /api/admin/users/[id]` route

**Files:**
- Create: `src/app/api/admin/users/[id]/route.ts`

**Interfaces:**
- Consumes: `requireAdmin` (`src/lib/require-admin.ts`), `pool` (`src/lib/db.ts`).
- Produces: `PATCH /api/admin/users/[id]` — consumed by Task 3's `AdminEditUserForm`.

- [ ] **Step 1: Write the route**

`src/app/api/admin/users/[id]/route.ts`:

```ts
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
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Verify via curl**

You need an admin session and at least one approved customer account (both should already exist in the dev DB from prior work — sign in as admin, look up an approved customer's id via `GET /api/admin/users`).

```bash
curl -s -c admin-cookies.txt -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<password>"}'

curl -s -b admin-cookies.txt http://localhost:3000/api/admin/users
# pick an approved user's id from the response, call it <customer-id>

curl -s -b admin-cookies.txt -X PATCH http://localhost:3000/api/admin/users/<customer-id> \
  -H "Content-Type: application/json" \
  -d '{"name":"Nome Editado","companyName":"Empresa Editada LTDA","documentType":"cnpj","documentNumber":"11222333000181","phone":"11999998888","zipCode":"04000-000","street":"Rua Nova","number":"50","neighborhood":"Vila Teste","city":"São Paulo","state":"SP"}'
```
Expected: `200` with `{ "user": { "name": "Nome Editado", "companyName": "Empresa Editada LTDA", "documentNumber": "11222333000181", ... } }`.

```bash
curl -s -o /dev/null -w "%{http_code}" -b admin-cookies.txt -X PATCH http://localhost:3000/api/admin/users/<customer-id> \
  -H "Content-Type: application/json" \
  -d '{"name":"X","companyName":"X","documentType":"cpf","documentNumber":"123","phone":"X","zipCode":"X","street":"X","number":"X","neighborhood":"X","city":"X","state":"X"}'
```
Expected: `400` (CPF with 3 digits instead of 11).

```bash
curl -s -o /dev/null -w "%{http_code}" -b admin-cookies.txt -X PATCH http://localhost:3000/api/admin/users/<some-admin-account-id> \
  -H "Content-Type: application/json" \
  -d '{"name":"X","companyName":"X","documentType":"cpf","documentNumber":"12345678901","phone":"X","zipCode":"X","street":"X","number":"X","neighborhood":"X","city":"X","state":"X"}'
```
Expected: `404` (the `where role = 'customer'` clause excludes admin accounts).

Run: `rm -f admin-cookies.txt`

- [ ] **Step 4: Commit**

```bash
git add src/app/api/admin/users/[id]/route.ts
git commit -m "feat: add admin route to edit a customer registration"
```

---

## Task 2: Split "Cadastros" into Solicitações / Cadastros sub-tabs

**Files:**
- Modify: `src/components/admin/ApprovalsPanel.tsx`

**Interfaces:**
- Consumes: `GET /api/admin/users`, `POST /api/admin/users/[id]/approve`, `POST /api/admin/users/[id]/reject` (all existing, unchanged).
- Produces: no new exports — this task only changes rendering/filtering inside `ApprovalsPanel`. Task 3 adds the "Editar" button and wires the modal into the same file.

- [ ] **Step 1: Replace the file**

Replace `src/components/admin/ApprovalsPanel.tsx` entirely:

```tsx
"use client";

import { useEffect, useState } from "react";

type ApprovalStatus = "pending" | "approved" | "rejected";
type SubTab = "solicitacoes" | "cadastros";

interface AdminUser {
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
  approvalStatus: ApprovalStatus;
}

const statusBadgeMeta: Record<ApprovalStatus, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "bg-amber-100 text-amber-700" },
  approved: { label: "Ativo", className: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "Rejeitado", className: "bg-red-100 text-red-700" },
};

const subTabs: { id: SubTab; label: string }[] = [
  { id: "solicitacoes", label: "Solicitações" },
  { id: "cadastros", label: "Cadastros" },
];

function UserCard({
  user,
  isActiveTab,
  onApprove,
  onReject,
}: {
  user: AdminUser;
  isActiveTab: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const badge = statusBadgeMeta[user.approvalStatus];

  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-brand-dark">{user.companyName}</p>
          <p className="text-xs text-brand-ink/70">
            {user.name} · {user.email}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      </div>
      <p className="mt-2 text-xs text-brand-ink/70">
        {user.documentType.toUpperCase()}: {user.documentNumber} · Tel: {user.phone}
      </p>
      <p className="text-xs text-brand-ink/70">
        {user.street}, {user.number} · {user.neighborhood} · {user.city}/{user.state} · CEP {user.zipCode}
      </p>
      <div className="mt-3 flex gap-2">
        {!isActiveTab && user.approvalStatus !== "approved" && (
          <button
            type="button"
            onClick={() => onApprove(user.id)}
            className="flex-1 rounded-full bg-brand-primary py-2 text-sm font-semibold text-white active:scale-95"
          >
            Aprovar
          </button>
        )}
        {user.approvalStatus !== "rejected" && (
          <button
            type="button"
            onClick={() => onReject(user.id)}
            className="flex-1 rounded-full bg-brand-cream py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
          >
            {isActiveTab ? "Desativar" : "Rejeitar"}
          </button>
        )}
      </div>
    </li>
  );
}

export function ApprovalsPanel() {
  const [subTab, setSubTab] = useState<SubTab>("solicitacoes");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) => response.json())
      .then((data) => setUsers(data.users))
      .catch(() => setError("Não foi possível carregar os cadastros."));
  }, []);

  const updateStatus = async (id: string, status: ApprovalStatus) => {
    await fetch(`/api/admin/users/${id}/${status === "approved" ? "approve" : "reject"}`, { method: "POST" });
    setUsers((current) =>
      current ? current.map((user) => (user.id === id ? { ...user, approvalStatus: status } : user)) : current,
    );
  };

  const visibleUsers = (users ?? []).filter((user) =>
    subTab === "cadastros" ? user.approvalStatus === "approved" : user.approvalStatus !== "approved",
  );

  return (
    <div>
      <div className="flex gap-2">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
              subTab === tab.id ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {users === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}
      {users !== null && visibleUsers.length === 0 && (
        <p className="mt-4 text-sm text-brand-ink/70">
          {subTab === "cadastros" ? "Nenhum cadastro ativo ainda." : "Nenhuma solicitação por aqui."}
        </p>
      )}

      {users !== null && visibleUsers.length > 0 && (
        <ul className="mt-4 space-y-3">
          {visibleUsers.map((user) => (
            <UserCard
              key={user.id}
              user={user}
              isActiveTab={subTab === "cadastros"}
              onApprove={(id) => updateStatus(id, "approved")}
              onReject={(id) => updateStatus(id, "rejected")}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Verify in the browser**

Run: `npm run dev`, log in at `/admin`, open "Cadastros".

1. Default sub-tab is "Solicitações" — shows only pending/rejected registrations (there should be at least one pending one already seeded in the dev DB: "Distribuidora Pendente LTDA" / `empresa.pendente@example.com`).
2. Approve that pending registration → it disappears from "Solicitações".
3. Switch to the "Cadastros" sub-tab → the just-approved company now appears there with an "Ativo" badge (not "Aprovado").
4. Click "Desativar" on that card → it disappears from "Cadastros" and reappears in "Solicitações" with a "Rejeitado" badge and an "Aprovar" button.
5. No "Editar" button yet on any card — that's Task 3.

- [ ] **Step 4: Commit**

```bash
git add src/components/admin/ApprovalsPanel.tsx
git commit -m "feat: split Cadastros into Solicitações and Cadastros sub-tabs"
```

---

## Task 3: Edit an active registration

**Files:**
- Create: `src/components/admin/AdminEditUserForm.tsx`
- Modify: `src/components/admin/ApprovalsPanel.tsx`

**Interfaces:**
- Consumes: `PATCH /api/admin/users/[id]` (Task 1); field patterns from `src/components/AuthScreen.tsx` (CNPJ/CPF toggle, digit-length validation, label/input Tailwind classes) — read that file for the exact validation wording before writing this task.
- Produces: `AdminEditUserForm({ user, onClose, onSaved }: { user: EditableUser; onClose: () => void; onSaved: (user: EditableUser) => void })`.

- [ ] **Step 1: Write `AdminEditUserForm`**

`src/components/admin/AdminEditUserForm.tsx`:

```tsx
"use client";

import { useState } from "react";

interface EditableUser {
  id: string;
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

interface AdminEditUserFormProps {
  user: EditableUser;
  onClose: () => void;
  onSaved: (user: EditableUser) => void;
}

export function AdminEditUserForm({ user, onClose, onSaved }: AdminEditUserFormProps) {
  const [name, setName] = useState(user.name);
  const [companyName, setCompanyName] = useState(user.companyName);
  const [documentType, setDocumentType] = useState<"cpf" | "cnpj">(user.documentType);
  const [documentNumber, setDocumentNumber] = useState(user.documentNumber);
  const [phone, setPhone] = useState(user.phone);
  const [zipCode, setZipCode] = useState(user.zipCode);
  const [street, setStreet] = useState(user.street);
  const [number, setNumber] = useState(user.number);
  const [neighborhood, setNeighborhood] = useState(user.neighborhood);
  const [city, setCity] = useState(user.city);
  const [state, setState] = useState(user.state);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary";
  const labelClass = "text-xs font-semibold text-brand-ink";

  const canSubmit =
    name.trim() !== "" &&
    companyName.trim() !== "" &&
    documentNumber.trim() !== "" &&
    phone.trim() !== "" &&
    zipCode.trim() !== "" &&
    street.trim() !== "" &&
    number.trim() !== "" &&
    neighborhood.trim() !== "" &&
    city.trim() !== "" &&
    state.trim() !== "";

  const submit = async () => {
    setError(null);

    const digits = documentNumber.replace(/\D/g, "");
    const expectedLength = documentType === "cpf" ? 11 : 14;
    if (digits.length !== expectedLength) {
      setError(documentType === "cpf" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          companyName: companyName.trim(),
          documentType,
          documentNumber: digits,
          phone: phone.trim(),
          zipCode: zipCode.trim(),
          street: street.trim(),
          number: number.trim(),
          neighborhood: neighborhood.trim(),
          city: city.trim(),
          state: state.trim(),
        }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível salvar.");
        return;
      }
      const { user: updated } = await response.json();
      onSaved(updated);
    } catch {
      setError("Não foi possível salvar. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Editar cadastro</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className={labelClass} htmlFor="edit-user-name">
              Nome (pessoa de contato)
            </label>
            <input id="edit-user-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-company">
              Nome da empresa
            </label>
            <input
              id="edit-user-company"
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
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
            <label className={labelClass} htmlFor="edit-user-document">
              Número do {documentType === "cpf" ? "CPF" : "CNPJ"}
            </label>
            <input
              id="edit-user-document"
              value={documentNumber}
              onChange={(event) => setDocumentNumber(event.target.value)}
              placeholder="Somente números"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-phone">
              Telefone
            </label>
            <input id="edit-user-phone" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-zip">
              CEP
            </label>
            <input id="edit-user-zip" value={zipCode} onChange={(event) => setZipCode(event.target.value)} className={inputClass} />
          </div>

          <div className="flex gap-3">
            <div className="flex-[3]">
              <label className={labelClass} htmlFor="edit-user-street">
                Rua
              </label>
              <input id="edit-user-street" value={street} onChange={(event) => setStreet(event.target.value)} className={inputClass} />
            </div>
            <div className="flex-1">
              <label className={labelClass} htmlFor="edit-user-number">
                Número
              </label>
              <input id="edit-user-number" value={number} onChange={(event) => setNumber(event.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-neighborhood">
              Bairro
            </label>
            <input
              id="edit-user-neighborhood"
              value={neighborhood}
              onChange={(event) => setNeighborhood(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-[3]">
              <label className={labelClass} htmlFor="edit-user-city">
                Cidade
              </label>
              <input id="edit-user-city" value={city} onChange={(event) => setCity(event.target.value)} className={inputClass} />
            </div>
            <div className="flex-1">
              <label className={labelClass} htmlFor="edit-user-state">
                UF
              </label>
              <input
                id="edit-user-state"
                value={state}
                onChange={(event) => setState(event.target.value.toUpperCase())}
                maxLength={2}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={!canSubmit || submitting}
          onClick={submit}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Wire it into `ApprovalsPanel`**

Modify `src/components/admin/ApprovalsPanel.tsx`:

Add the import at the top:

```ts
import { AdminEditUserForm } from "@/components/admin/AdminEditUserForm";
```

Add an `onEdit` prop to `UserCard`'s props type and call signature:

```ts
function UserCard({
  user,
  isActiveTab,
  onApprove,
  onReject,
  onEdit,
}: {
  user: AdminUser;
  isActiveTab: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onEdit: (user: AdminUser) => void;
}) {
```

Add an "Editar" button as the first button inside the existing `<div className="mt-3 flex gap-2">` block in `UserCard`, right before the "Aprovar" button:

```tsx
{isActiveTab && (
  <button
    type="button"
    onClick={() => onEdit(user)}
    className="flex-1 rounded-full bg-brand-dark py-2 text-sm font-semibold text-white active:scale-95"
  >
    Editar
  </button>
)}
```

In `ApprovalsPanel`, add an `editingUser` state right after the `error` state:

```ts
const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
```

Pass `onEdit={setEditingUser}` to every `<UserCard>` usage:

```tsx
<UserCard
  key={user.id}
  user={user}
  isActiveTab={subTab === "cadastros"}
  onApprove={(id) => updateStatus(id, "approved")}
  onReject={(id) => updateStatus(id, "rejected")}
  onEdit={setEditingUser}
/>
```

Add the modal render at the end of the component's returned JSX, as a sibling of the outer `<div>`'s closing (i.e., right after the closing `</div>` of the current top-level return, wrap both in a fragment — or simpler, add it as the last child inside the existing top-level `<div>`, right after the `{users !== null && visibleUsers.length > 0 && (...)}` block):

```tsx
{editingUser && (
  <AdminEditUserForm
    user={editingUser}
    onClose={() => setEditingUser(null)}
    onSaved={(updated) => {
      setUsers((current) =>
        current ? current.map((existing) => (existing.id === updated.id ? { ...existing, ...updated } : existing)) : current,
      );
      setEditingUser(null);
    }}
  />
)}
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`, log in at `/admin`, open "Cadastros" → "Cadastros" sub-tab (needs at least one active/approved registration — approve one from "Solicitações" first if needed).

1. Click "Editar" on an active card → modal opens pre-filled with that company's current data.
2. Change the phone number and the city, click "Salvar" → modal closes, the card shows the updated phone/city immediately (no page reload needed).
3. Reload the page → the change persisted.
4. Open "Editar" again, clear the CPF/CNPJ field down to 3 digits, click "Salvar" → inline error "CPF deve ter 11 dígitos." (or CNPJ equivalent), modal stays open.
5. Confirm there's no way to edit the email anywhere in the modal.

- [ ] **Step 5: Commit**

```bash
git add src/components/admin/AdminEditUserForm.tsx src/components/admin/ApprovalsPanel.tsx
git commit -m "feat: let admin edit an active customer registration"
```

---

## Task 4: End-to-end pass

**Files:** none (verification only).

- [ ] **Step 1: Full manual run-through**

Run: `npm run dev`. Log in at `/admin`.

1. "Cadastros" tab opens on "Solicitações" by default, showing the pending seed account ("Distribuidora Pendente LTDA") plus any other pending/rejected registrations.
2. Approve it → disappears from Solicitações.
3. Switch to "Cadastros" sub-tab → it's there with an "Ativo" badge.
4. Edit it (change company name and address) → saves, persists across reload.
5. Click "Desativar" → moves back to "Solicitações" with "Rejeitado" badge; that company's login at `/` shows the "cadastro não aprovado" screen (pre-existing gate, unchanged).
6. Re-approve it from "Solicitações" → back in "Cadastros" as "Ativo".
7. `curl -s -o /dev/null -w "%{http_code}" -X PATCH http://localhost:3000/api/admin/users/<id>` (no cookie, no body) → `403`.

Expected: every step matches, no console errors in the browser dev tools.

No commit needed for this task — it's verification only.
