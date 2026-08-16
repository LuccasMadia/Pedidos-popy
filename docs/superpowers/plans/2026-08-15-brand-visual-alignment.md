# Brand Visual Alignment (Pedidos ↔ Landing Page) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Pedidos app use the real Popy brand identity (colors + logo) from the landing page (`../ladingpage`), instead of the currently-mismatched pink/purple palette and text-only "Popy" headers.

**Architecture:** Pedidos already references color via semantic CSS custom properties (`--brand-primary`, `--brand-dark`, etc.) consumed through Tailwind (`bg-brand-primary`, `text-brand-dark`, ...) everywhere in the component tree — so the color fix is a single-file value swap in `src/app/globals.css`, no component touches needed. Logo replacement needs a small shared `Logo` component (`next/image` wrapping the copied `popy-logo.png` asset) used at the 6 header locations that currently render literal "Popy" / "Popy Admin" text.

**Tech Stack:** Next.js App Router, Tailwind v4 (`@theme inline` token mapping), `next/image`.

**Testing note:** This project has no automated test runner (no `jest`/`vitest` in `package.json` — matches the convention already established in the four prior plans under `docs/superpowers/plans/`). Every task ends in `npx tsc --noEmit`, `npm run lint`, and a manual verification step via `npm run dev` instead of an automated test.

## Global Constraints

- Keep all existing semantic token names as-is (`--brand-primary`, `--brand-secondary`, `--brand-accent`, `--brand-dark`, `--brand-ink`, `--brand-cream`, `--background`, `--foreground`, `--status-*`) — only their hex values change. Do not rename tokens or touch the Tailwind class names in components.
- Do not restructure Pedidos layout (stays mobile-first, `max-w-md`, fixed bottom tab bar) — this plan only changes color values, one image asset, and swaps text headers for the `Logo` component. No component gets a new layout.
- Do not modify anything under `../ladingpage` — it is the source of truth; Pedidos only copies from it.
- `src/lib/data.ts` stays the single source of truth for flavors — only the `color` hex values change, not structure.

---

## Task 1: Brand color tokens

**Files:**
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: no new interfaces — this task only changes CSS custom property values already consumed by every component via Tailwind utility classes (`bg-brand-primary`, `text-brand-dark`, `ring-brand-dark/10`, etc.). Nothing downstream needs to change to pick this up.

- [ ] **Step 1: Replace the token values and fix the misleading header comment**

Current `src/app/globals.css`:

```css
@import "tailwindcss";

/*
 * Same brand tokens as the landing page (ladingpage/src/app/globals.css),
 * plus status tones used only by the orders panel.
 */
:root {
  --background: #fffaf3;
  --foreground: #241534;

  --brand-primary: #ff3d7f;
  --brand-secondary: #ff9f1c;
  --brand-accent: #7ed957;
  --brand-dark: #241534;
  --brand-cream: #fffaf3;
  --brand-ink: #4a3b5c;

  --status-novo: #3b82f6;
  --status-preparo: #ff9f1c;
  --status-pronto: #7ed957;
  --status-entregue: #8c8296;
}
```

Replace with:

```css
@import "tailwindcss";

/*
 * Brand tokens sourced from the landing page palette
 * (ladingpage/src/app/globals.css / ladingpage/public/images/popy-logo.png),
 * plus status tones used only by the orders panel (no landing equivalent).
 */
:root {
  --background: #fff8ea;
  --foreground: #191507;

  --brand-primary: #f2711c;
  --brand-secondary: #d81e2c;
  --brand-accent: #8bc53f;
  --brand-dark: #191507;
  --brand-cream: #fff8ea;
  --brand-ink: #191507;

  --status-novo: #3b82f6;
  --status-preparo: #f2711c;
  --status-pronto: #8bc53f;
  --status-entregue: #8c8296;
}
```

Leave the rest of the file (the `@theme inline` block and `body` rule) unchanged — they already reference these same variable names.

- [ ] **Step 2: Type-check and lint**

Run: `npx tsc --noEmit`
Expected: no errors (this is a CSS-only change).

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 3: Manual visual check**

Run: `npm run dev`, open `http://localhost:3000`.

- On the login screen, the "Entrar"/"Criar conta" segmented toggle's active pill and the submit button should now be **orange** (`#f2711c`), not pink.
- Log in as an approved customer, open "Novo pedido" — the cart badge count and any secondary accents should be **red** (`#d81e2c`), not orange-pink.
- Open `/admin` (as an admin user) → "Vendas" tab — the period-selector active pill and the revenue line chart should be orange, and page headings ("Popy Admin", card titles) should read in near-black `#191507` instead of dark purple.
- Confirm no pink (`#ff3d7f`) or purple (`#241534`/`#4a3b5c`) remains visible anywhere in the app.

- [ ] **Step 4: Commit**

```bash
git add src/app/globals.css
git commit -m "feat: align Pedidos color tokens with landing page brand palette"
```

---

## Task 2: Real logo in place of text headers

**Files:**
- Create: `public/images/popy-logo.png` (copied from `../ladingpage/public/images/popy-logo.png`)
- Create: `src/components/Logo.tsx`
- Modify: `src/components/AuthScreen.tsx:93-95`
- Modify: `src/app/page.tsx:114-121, 132-136, 148-154`
- Modify: `src/app/admin/page.tsx:26-29, 72-77, 91-95`

**Interfaces:**
- Produces: `Logo({ className }: { className?: string }) => JSX.Element` — a client-agnostic component (no `"use client"` needed, it has no state/handlers) rendered by all three modified files.

- [ ] **Step 1: Copy the logo asset**

Run:
```bash
mkdir -p public/images
cp "../ladingpage/public/images/popy-logo.png" "public/images/popy-logo.png"
```

- [ ] **Step 2: Create the `Logo` component**

`src/components/Logo.tsx`:

```tsx
import Image from "next/image";

interface LogoProps {
  className?: string;
}

export function Logo({ className = "h-9 w-auto" }: LogoProps) {
  return (
    <Image
      src="/images/popy-logo.png"
      alt="Popy Sucos"
      width={176}
      height={88}
      className={className}
    />
  );
}
```

- [ ] **Step 3: Use it in `AuthScreen.tsx`**

Current (`src/components/AuthScreen.tsx:93-95`):

```tsx
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
      <p className="font-display text-2xl text-brand-dark">Popy</p>
```

Replace with:

```tsx
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
      <Logo className="h-9 w-auto" />
```

Add the import at the top of the file, alongside the existing `"use client"` / `authClient` imports:

```tsx
import { Logo } from "@/components/Logo";
```

- [ ] **Step 4: Use it in `app/page.tsx` (3 spots: pending screen, rejected screen, main header)**

Add the import near the other component imports (after the `AuthScreen` import):

```tsx
import { Logo } from "@/components/Logo";
```

Current pending-approval block (`src/app/page.tsx:114-121`):

```tsx
  if (session.user.role !== "admin" && session.user.approvalStatus === "pending") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-2xl text-brand-dark">Popy</p>
        <p className="mt-3 text-sm text-brand-ink/70">
          Seu cadastro está em análise. Assim que for aprovado, você poderá fazer pedidos.
        </p>
```

Replace the logo line:

```tsx
  if (session.user.role !== "admin" && session.user.approvalStatus === "pending") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <Logo className="h-10 w-auto" />
        <p className="mt-3 text-sm text-brand-ink/70">
          Seu cadastro está em análise. Assim que for aprovado, você poderá fazer pedidos.
        </p>
```

Current rejected block (`src/app/page.tsx:132-136`):

```tsx
  if (session.user.role !== "admin" && session.user.approvalStatus === "rejected") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-2xl text-brand-dark">Popy</p>
        <p className="mt-3 text-sm text-brand-ink/70">Seu cadastro não foi aprovado.</p>
```

Replace the logo line:

```tsx
  if (session.user.role !== "admin" && session.user.approvalStatus === "rejected") {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <Logo className="h-10 w-auto" />
        <p className="mt-3 text-sm text-brand-ink/70">Seu cadastro não foi aprovado.</p>
```

Current main header (`src/app/page.tsx:148-154`):

```tsx
  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
      <header className="flex items-center justify-between px-4 pb-2 pt-6">
        <div>
          <p className="font-display text-2xl text-brand-dark">Popy</p>
          <p className="text-sm text-brand-ink/70">Painel de Pedidos</p>
        </div>
```

Replace the logo line:

```tsx
  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
      <header className="flex items-center justify-between px-4 pb-2 pt-6">
        <div>
          <Logo className="h-8 w-auto" />
          <p className="text-sm text-brand-ink/70">Painel de Pedidos</p>
        </div>
```

- [ ] **Step 5: Use it in `app/admin/page.tsx` (3 spots: login, access denied, dashboard header)**

Add the import near the top of the file, alongside the other imports:

```tsx
import { Logo } from "@/components/Logo";
```

Current `AdminLogin` heading (`src/app/admin/page.tsx:26-29`):

```tsx
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-brand-dark">Popy Admin</p>
      <p className="mt-1 text-sm text-brand-ink/70">Entre com sua conta de administrador</p>
```

Replace with:

```tsx
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <div className="flex items-center gap-2">
        <Logo className="h-8 w-auto" />
        <span className="font-display text-lg text-brand-dark">Admin</span>
      </div>
      <p className="mt-1 text-sm text-brand-ink/70">Entre com sua conta de administrador</p>
```

Current `AccessDenied` (`src/app/admin/page.tsx:72-77`) has no logo at all today:

```tsx
function AccessDenied() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-2xl text-brand-dark">Acesso negado</p>
      <p className="mt-2 text-sm text-brand-ink/70">Essa conta não tem permissão de administrador.</p>
```

Add the logo above the heading:

```tsx
function AccessDenied() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo className="h-10 w-auto" />
      <p className="mt-4 font-display text-2xl text-brand-dark">Acesso negado</p>
      <p className="mt-2 text-sm text-brand-ink/70">Essa conta não tem permissão de administrador.</p>
```

Current `AdminDashboard` header (`src/app/admin/page.tsx:91-95`):

```tsx
  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <p className="font-display text-2xl text-brand-dark">Popy Admin</p>
        <button
```

Replace with:

```tsx
  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Logo className="h-8 w-auto" />
          <span className="font-display text-lg text-brand-dark">Admin</span>
        </div>
        <button
```

- [ ] **Step 6: Type-check and lint**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npm run lint`
Expected: no errors. (`next/image` requires the `alt` prop, which is already set — the ESLint Next.js plugin would flag it otherwise.)

- [ ] **Step 7: Manual visual check**

Run: `npm run dev`.

- Log out fully and load `/` — the login/signup screen shows the real Popy logo image (orange script wordmark with green leaf) instead of plain text "Popy".
- While logged in as an approved customer, the app header shows the logo instead of text "Popy", still next to the "Painel de Pedidos" subtitle.
- If you have (or can temporarily flip a test user to) `pending`/`rejected` approval status, confirm those two screens show the logo above their message.
- Load `/admin` logged out — the admin login screen shows the logo next to "Admin".
- Load `/admin` as a non-admin session — the "Acesso negado" screen now shows the logo above the heading (it previously had no branding).
- Load `/admin` as an admin — the dashboard header shows the logo next to "Admin", to the left of the "Sair" button.
- The logo should render crisply (not stretched or blurry) at every size (`h-8`, `h-9`, `h-10`).

- [ ] **Step 8: Commit**

```bash
git add public/images/popy-logo.png src/components/Logo.tsx src/components/AuthScreen.tsx src/app/page.tsx src/app/admin/page.tsx
git commit -m "feat: use the real Popy logo instead of text headers in Pedidos"
```

---

## Task 3: Align flavor colors with the landing page

**Files:**
- Modify: `src/lib/data.ts:1-68`

**Interfaces:**
- Produces: no interface changes — `Flavor.color` values change, the `Flavor` type and `flavors` array shape stay identical, so every consumer (`FlavorRow.tsx`, `NewOrderView.tsx`, icons) keeps working unmodified.

- [ ] **Step 1: Update the file header comment and the three shared flavor colors**

Current (`src/lib/data.ts:1-3`):

```ts
// Single source of truth for flavors and mock order data.
// Colors here are fictitious placeholders until real product photos exist —
// swap `color` for a photo-driven token once flavor images are shot.
```

Replace with:

```ts
// Single source of truth for flavors and mock order data.
// Colors for flavors shared with the landing page (acerola, laranja-acerola,
// abacaxi-hortela) match ../ladingpage/src/lib/content.ts exactly. "laranja"
// has no landing equivalent and keeps its own orange-family placeholder.
```

Current acerola entry (`src/lib/data.ts:36-45`):

```ts
  {
    id: "acerola",
    name: "Acerola",
    description: "Suco de acerola 100% natural",
    color: "#C31F27",
```

Change `color` to `"#D81E2C"`.

Current laranja-acerola entry (`src/lib/data.ts:46-56`):

```ts
  {
    id: "laranja-acerola",
    name: "Laranja com Acerola",
    description: "Mistura equilibrada de laranja e acerola",
    color: "#D9662E",
```

Change `color` to `"#F2711C"`.

Current abacaxi-hortela entry (`src/lib/data.ts:57-67`):

```ts
  {
    id: "abacaxi-hortela",
    name: "Abacaxi com Hortelã",
    description: "Abacaxi refrescante com toque de hortelã",
    color: "#6FA33D",
```

Change `color` to `"#8BC53F"`.

Leave the `laranja` entry's `color: "#F2900C"` unchanged — it has no landing-page equivalent.

- [ ] **Step 2: Type-check and lint**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 3: Manual visual check**

Run: `npm run dev`, log in as an approved customer, open "Novo pedido".

- The Acerola flavor icon circle is a slightly deeper red than before.
- The Laranja com Acerola flavor icon circle is now the same orange as the brand/primary color (`#F2711C`) — visibly different from the plain "Laranja" flavor's icon, which stays a distinct orange tone (`#F2900C`).
- The Abacaxi com Hortelã flavor icon circle is a slightly brighter green than before.
- Expand each flavor row and confirm the `+`/`-` buttons still use the matching flavor color.

- [ ] **Step 4: Commit**

```bash
git add src/lib/data.ts
git commit -m "feat: align shared flavor colors with landing page brand hexes"
```
