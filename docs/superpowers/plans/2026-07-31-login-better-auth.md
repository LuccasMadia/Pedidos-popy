# Sistema de login com better-auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar login/cadastro de clientes por email e senha com better-auth, protegendo o app inteiro atrás de um gate client-side, usando Postgres do Supabase como banco.

**Architecture:** Better-auth roda como Route Handler Next.js (`/api/auth/*`) usando o adapter nativo Kysely sobre um `Pool` do `pg` apontando para o Supabase. No client, `authClient.useSession()` decide entre renderizar `AuthScreen` (login/cadastro) ou o painel atual (`Home`). Sem middleware, sem rotas novas, sem Server Components — tudo permanece client-side como já é hoje.

**Tech Stack:** Next.js 16 (App Router), React 19, better-auth 1.6.x, `pg` 8.x (driver Postgres puro, sem ORM), Supabase Postgres, Tailwind CSS 4.

## Global Constraints

- Único método de autenticação: email + senha (`emailAndPassword.enabled: true`). Sem OAuth/social login.
- Sem verificação de email, sem "esqueci minha senha" — fora de escopo.
- Sem middleware, sem Server Components, sem rotas `/login` dedicadas — gate 100% client-side via `useSession()`.
- Nenhuma mudança no fluxo de `CartSheet` (campo "Nome do cliente" continua manual, não vinculado à sessão).
- `orders`/`flavors` continuam em memória em `src/lib/data.ts` — só as tabelas do better-auth vão para o Postgres.
- `DATABASE_URL` e `BETTER_AUTH_SECRET` são segredos: só em `.env.local` (gitignored), nunca commitados.

---

### Task 1: Instalar dependências e configurar variáveis de ambiente

**Files:**
- Modify: `package.json` (via `npm install`)
- Create: `.env.local` (não commitado — gitignored por `.env*`)
- Create: `.env.example`

**Interfaces:**
- Produces: `process.env.DATABASE_URL` (connection string Postgres do Supabase), `process.env.BETTER_AUTH_SECRET` (string aleatória usada pelo better-auth pra assinar sessões), `process.env.BETTER_AUTH_URL` (URL base do app, `http://localhost:3000` em dev) — consumidos pela Task 2 (`src/lib/auth.ts`).

- [ ] **Step 1: Instalar better-auth e pg**

Run: `npm install better-auth pg`
Run: `npm install -D @types/pg`

Expected: `package.json` ganha `better-auth` e `pg` em `dependencies`, `@types/pg` em `devDependencies`.

- [ ] **Step 2: Gerar o secret do better-auth**

Run: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

Copie o valor impresso — vai ser usado no próximo passo.

- [ ] **Step 3: Criar `.env.local`**

Crie o arquivo `.env.local` na raiz do projeto com o conteúdo (substitua pelos valores reais — a connection string é a que você já tem do Supabase, o secret é o valor gerado no Step 2):

```
DATABASE_URL=postgresql://<usuario>:<senha>@<host>:<porta>/<banco>
BETTER_AUTH_SECRET=<valor-gerado-no-step-2>
BETTER_AUTH_URL=http://localhost:3000
```

- [ ] **Step 4: Criar `.env.example`**

```
DATABASE_URL=postgresql://user:password@host:port/database
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
```

- [ ] **Step 5: Verificar que `.env.local` não será commitado**

Run: `git status --short`

Expected: `.env.local` NÃO aparece na lista (coberto por `.env*` no `.gitignore`). `.env.example` aparece como untracked — isso é esperado, ele será adicionado forçadamente no commit (Step 7), já que `.env*` também cobre ele.

- [ ] **Step 6: Commitar `package.json`, `package-lock.json` e `.env.example`**

```bash
git add package.json package-lock.json
git add -f .env.example
git commit -m "chore: add better-auth and pg dependencies"
```

---

### Task 2: Configurar o servidor better-auth e o route handler

**Files:**
- Create: `src/lib/auth.ts`
- Create: `src/app/api/auth/[...all]/route.ts`

**Interfaces:**
- Consumes: `process.env.DATABASE_URL`, `process.env.BETTER_AUTH_SECRET` (Task 1)
- Produces: `auth` (instância `betterAuth`, exportada de `src/lib/auth.ts`) — consumida pela CLI de migração (Task 3) e implicitamente pelo route handler.

- [ ] **Step 1: Criar `src/lib/auth.ts`**

```ts
import { betterAuth } from "better-auth";
import { Pool } from "pg";

export const auth = betterAuth({
  database: new Pool({
    connectionString: process.env.DATABASE_URL,
  }),
  emailAndPassword: {
    enabled: true,
  },
});
```

- [ ] **Step 2: Criar o route handler `src/app/api/auth/[...all]/route.ts`**

```ts
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { GET, POST } = toNextJsHandler(auth);
```

- [ ] **Step 3: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros de tipo relacionados a `src/lib/auth.ts` ou ao route handler.

- [ ] **Step 4: Commit**

```bash
git add src/lib/auth.ts "src/app/api/auth/[...all]/route.ts"
git commit -m "feat: configure better-auth server instance and route handler"
```

---

### Task 3: Gerar e rodar a migração do banco no Supabase

**Files:**
- Create: `src/lib/generated/` ou raiz — arquivo de migração gerado pela CLI (caminho exato depende da saída da CLI, tipicamente uma migration SQL sob controle do better-auth; **não edite manualmente o SQL gerado**)

**Interfaces:**
- Consumes: `auth` de `src/lib/auth.ts` (Task 2), `DATABASE_URL` (Task 1)
- Produces: tabelas `user`, `session`, `account`, `verification` no Postgres do Supabase — consumidas por todo o fluxo de auth nas tasks seguintes.

- [ ] **Step 1: Gerar o schema**

Run: `npx @better-auth/cli generate`

Expected: a CLI detecta `src/lib/auth.ts`, imprime o schema (tabelas `user`, `session`, `account`, `verification`) e pergunta se deve gerar o arquivo — confirme (`Y`).

- [ ] **Step 2: Rodar a migração contra o Supabase**

Run: `npx @better-auth/cli migrate`

Expected: a CLI conecta usando `DATABASE_URL`, mostra as tabelas/colunas que serão criadas, pede confirmação — confirme (`Y`) — e cria as tabelas no Supabase.

- [ ] **Step 3: Confirmar as tabelas no Supabase**

No painel do Supabase (Table Editor ou SQL Editor), rode:

```sql
select table_name from information_schema.tables where table_schema = 'public';
```

Expected: lista inclui `user`, `session`, `account`, `verification`.

- [ ] **Step 4: Commit (se a CLI gerou algum arquivo versionável, ex. histórico de migração)**

```bash
git status --short
```

Se houver arquivos novos gerados pela CLI (ex. pasta de migrations), adicione-os:

```bash
git add <arquivos-gerados-pela-cli>
git commit -m "chore: run better-auth database migration on Supabase"
```

Se a CLI não deixou nenhum arquivo rastreável (comum quando ela só aplica DDL direto no banco), pule este commit.

---

### Task 4: Criar o auth client e a tela de login/cadastro

**Files:**
- Create: `src/lib/auth-client.ts`
- Create: `src/components/AuthScreen.tsx`

**Interfaces:**
- Consumes: nenhuma dependência de tasks anteriores além do endpoint `/api/auth/*` (Task 2) já estar no ar.
- Produces: `authClient` (exportado de `src/lib/auth-client.ts`, com `useSession`, `signIn.email`, `signUp.email`, `signOut`) — consumido pela Task 5 (`page.tsx`) e pelo próprio `AuthScreen`. `AuthScreen` (componente sem props, `() => React.JSX.Element`) — consumido pela Task 5.

- [ ] **Step 1: Criar `src/lib/auth-client.ts`**

```ts
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
```

- [ ] **Step 2: Criar `src/components/AuthScreen.tsx`**

```tsx
"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

type Mode = "signin" | "signup";

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit =
    email.trim() !== "" && password.trim() !== "" && (mode === "signin" || name.trim() !== "");

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);

    const result =
      mode === "signin"
        ? await authClient.signIn.email({ email: email.trim(), password })
        : await authClient.signUp.email({ email: email.trim(), password, name: name.trim() });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-brand-dark">Popy</p>
      <p className="mt-1 text-sm text-brand-ink/70">
        {mode === "signin" ? "Entre para fazer seu pedido" : "Crie sua conta para pedir"}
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
            <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-name">
              Nome
            </label>
            <input
              id="auth-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome"
              className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-email">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="seu@email.com"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-password">
            Senha
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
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

- [ ] **Step 3: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros de tipo.

- [ ] **Step 4: Commit**

```bash
git add src/lib/auth-client.ts src/components/AuthScreen.tsx
git commit -m "feat: add auth client and login/signup screen"
```

---

### Task 5: Ligar o gate de sessão em `page.tsx` e adicionar logout no header

**Files:**
- Modify: `src/app/page.tsx:1-30` (imports e topo do componente `Home`), `src/app/page.tsx:96-100` (header)
- Modify: `src/components/icons.tsx` (novo `LogoutIcon`)

**Interfaces:**
- Consumes: `authClient` de `src/lib/auth-client.ts` (Task 4), `AuthScreen` de `src/components/AuthScreen.tsx` (Task 4)
- Produces: nenhuma — task final, ponta do fluxo.

- [ ] **Step 1: Adicionar `LogoutIcon` em `src/components/icons.tsx`**

Adicione ao final do arquivo, seguindo o padrão dos outros ícones:

```tsx
export function LogoutIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 8l-4 4 4 4M6 12h11"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
```

- [ ] **Step 2: Importar `authClient`, `AuthScreen` e `LogoutIcon` em `src/app/page.tsx`**

No topo do arquivo, junto aos imports existentes:

```ts
import { authClient } from "@/lib/auth-client";
import { AuthScreen } from "@/components/AuthScreen";
import { LogoutIcon } from "@/components/icons";
```

- [ ] **Step 3: Adicionar o gate de sessão no início do componente `Home`**

Logo na primeira linha do corpo de `export default function Home() {`, antes de `const [tab, setTab] = useState<Tab>("novo");`:

```ts
const { data: session, isPending } = authClient.useSession();
```

- [ ] **Step 4: Adicionar o early-return de loading e de tela de login, logo após todos os hooks existentes (após a declaração de `advanceStatus`, antes do `return` final)**

```ts
if (isPending) {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-sm text-brand-ink/70">Carregando...</p>
    </div>
  );
}

if (!session) {
  return <AuthScreen />;
}
```

Nota: os hooks (`useState`, `useMemo`) continuam todos antes desses `if`s — React exige que hooks rodem sempre na mesma ordem, então nenhum hook pode vir depois desses early-returns.

- [ ] **Step 5: Adicionar o botão de logout no header**

Troque o header atual:

```tsx
<header className="px-4 pb-2 pt-6">
  <p className="font-display text-2xl text-brand-dark">Popy</p>
  <p className="text-sm text-brand-ink/70">Painel de Pedidos</p>
</header>
```

por:

```tsx
<header className="flex items-center justify-between px-4 pb-2 pt-6">
  <div>
    <p className="font-display text-2xl text-brand-dark">Popy</p>
    <p className="text-sm text-brand-ink/70">Painel de Pedidos</p>
  </div>
  <button
    type="button"
    onClick={() => authClient.signOut()}
    aria-label="Sair"
    className="flex h-9 w-9 items-center justify-center rounded-full text-brand-ink/70 active:scale-90"
  >
    <LogoutIcon className="h-5 w-5" />
  </button>
</header>
```

- [ ] **Step 6: Verificar que o projeto compila**

Run: `npx tsc --noEmit`

Expected: sem erros de tipo.

- [ ] **Step 7: Rodar o app e testar manualmente**

Run: `npm run dev`

Abra `http://localhost:3000` e valide, em ordem:
1. Sem sessão, a tela de login aparece (não o painel).
2. Clique em "Criar conta", preencha nome/email/senha, envie → cai direto no painel de pedidos.
3. Clique no botão de logout no header → volta para a tela de login.
4. Alterne para "Entrar", use as mesmas credenciais → volta ao painel.
5. Faça logout de novo, tente "Entrar" com senha errada → mensagem de erro inline aparece, painel não é exibido.
6. Tente "Criar conta" de novo com o mesmo email → mensagem de erro inline ("already exists" ou similar).
7. Logado, dê F5 (recarregar a página) → sessão persiste, painel continua visível (não volta pro login).

- [ ] **Step 8: Commit**

```bash
git add src/app/page.tsx src/components/icons.tsx
git commit -m "feat: gate the order panel behind login and add logout"
```

---

## Self-Review Notes

- **Spec coverage:** banco de dados → Task 1 + 3; backend (auth.ts + route handler) → Task 2; frontend (auth-client, AuthScreen, gate em page.tsx, logout) → Task 4 + 5; tratamento de erros → Task 4 (Step 2, `result.error`); testes manuais → Task 5 Step 7 (replica os 6 cenários da spec, mais o teste de persistência ao recarregar).
- **Fora de escopo respeitado:** nenhuma task cria middleware, rotas `/login`, verificação de email, OAuth, ou mexe no campo "Nome do cliente" do `CartSheet`.
- **Consistência de tipos:** `authClient.useSession()` retorna `{ data: session, isPending }` (Task 5 Step 3) — mesmo formato usado em `AuthScreen` implicitamente via `authClient.signIn.email` / `signUp.email` retornando `{ error }` (Task 4 Step 2). `AuthScreen` não recebe props em nenhum dos dois usos.
