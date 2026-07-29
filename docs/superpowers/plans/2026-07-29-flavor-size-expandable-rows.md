# Abas de Sabor Expansíveis com Tamanhos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o grid 2 colunas de sabores por uma lista vertical de linhas full-width e expansíveis, onde cada sabor mostra apenas ícone + seta quando fechado, e nome + descrição + tamanhos (300ml/500ml/1L) com stepper de quantidade quando aberto.

**Architecture:** Migração do modelo de dados de "preço único por sabor" para "preço por tamanho" (`Flavor.sizes: FlavorSize[]`), com uma chave de carrinho composta (`` `${FlavorId}__${SizeId}` ``) centralizada em `src/lib/cart.ts`. O card `FlavorCard` é substituído por `FlavorRow`, um componente com estado de expansão local (múltiplas linhas podem estar abertas ao mesmo tempo). `page.tsx`, `CartSheet` e `OrderCard` são atualizados para propagar `sizeId` ao longo de todo o fluxo de carrinho e pedidos.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4. Sem framework de testes instalado no projeto.

## Global Constraints

- Este projeto não tem framework de testes (`jest`/`vitest`) instalado — não faz parte deste plano instalá-lo. Verificação usa `npx tsc --noEmit` (type-check), `npm run lint`, e checagem manual no navegador via `npm run dev`.
- Preços dos tamanhos (spec, seção 1): Laranja e Acerola — 300ml R$ 9,90 / 500ml R$ 13,90 / 1L R$ 19,90. Laranja com Acerola — 300ml R$ 10,90 / 500ml R$ 14,90 / 1L R$ 20,90. Abacaxi com Hortelã — 300ml R$ 11,90 / 500ml R$ 15,90 / 1L R$ 22,90.
- Estado de expansão da linha de sabor é local ao componente (`useState`), não um acordeão — múltiplas linhas podem ficar abertas simultaneamente (spec, seção 2).
- Linha fechada mostra: ícone à esquerda, seta à direita, e um badge numérico com a soma de quantidades de todos os tamanhos daquele sabor no carrinho (só quando > 0).
- Alguns tasks intermediários deixam `npx tsc --noEmit` com erros esperados em arquivos ainda não migrados — cada task lista exatamente quais erros são esperados. Só a partir da Task 5 o build deve ficar 100% limpo.

---

### Task 0: Setup do repositório git

**Files:**
- Create: `.git/` (via `git init`)

**Interfaces:**
- Nenhuma — task de infraestrutura, não produz código consumido por outras tasks.

- [ ] **Step 1: Verificar que não há repositório git**

Run: `git status`
Expected: erro `fatal: not a git repository ...`

- [ ] **Step 2: Inicializar o repositório e criar o commit baseline**

```bash
git init
git add -A
git commit -m "chore: baseline commit before flavor-size feature"
```

- [ ] **Step 3: Confirmar o commit**

Run: `git log --oneline`
Expected: uma linha, `chore: baseline commit before flavor-size feature`

---

### Task 1: Modelo de dados — tamanhos por sabor e chave de carrinho

**Files:**
- Modify: `src/lib/data.ts` (reescrita completa do arquivo)
- Create: `src/lib/cart.ts`

**Interfaces:**
- Produces (`src/lib/data.ts`): `type SizeId = "300" | "500" | "1000"`; `interface FlavorSize { id: SizeId; label: string; price: number }`; `interface Flavor { id: FlavorId; name: string; description: string; color: string; sizes: FlavorSize[] }` (campo `price` removido); `function sizeById(flavorId: FlavorId, sizeId: SizeId): FlavorSize`; `interface OrderItem { flavorId: FlavorId; sizeId: SizeId; qty: number }`; `function orderTotal(items: OrderItem[]): number` (assinatura inalterada, implementação usa `sizeById`).
- Produces (`src/lib/cart.ts`): `type CartKey = \`${FlavorId}__${SizeId}\``; `type Cart = Partial<Record<CartKey, number>>`; `function cartKey(flavorId: FlavorId, sizeId: SizeId): CartKey`; `function parseCartKey(key: CartKey): { flavorId: FlavorId; sizeId: SizeId }`; `function cartEntries(cart: Cart): { flavorId: FlavorId; sizeId: SizeId; qty: number }[]`; `function flavorQtyInCart(cart: Cart, flavorId: FlavorId): number`.
- Consumes: nada (base do resto do plano).

- [ ] **Step 1: Reescrever `src/lib/data.ts`**

```ts
// Single source of truth for flavors and mock order data.
// Colors here are fictitious placeholders until real product photos exist —
// swap `color` for a photo-driven token once flavor images are shot.

export type FlavorId = "laranja" | "acerola" | "laranja-acerola" | "abacaxi-hortela";

export type SizeId = "300" | "500" | "1000";

export interface FlavorSize {
  id: SizeId;
  label: string;
  price: number;
}

export interface Flavor {
  id: FlavorId;
  name: string;
  description: string;
  color: string;
  sizes: FlavorSize[];
}

export const flavors: Flavor[] = [
  {
    id: "laranja",
    name: "Laranja",
    description: "Suco de laranja 100% natural",
    color: "#F2900C",
    sizes: [
      { id: "300", label: "300ml", price: 9.9 },
      { id: "500", label: "500ml", price: 13.9 },
      { id: "1000", label: "1L", price: 19.9 },
    ],
  },
  {
    id: "acerola",
    name: "Acerola",
    description: "Suco de acerola 100% natural",
    color: "#C31F27",
    sizes: [
      { id: "300", label: "300ml", price: 9.9 },
      { id: "500", label: "500ml", price: 13.9 },
      { id: "1000", label: "1L", price: 19.9 },
    ],
  },
  {
    id: "laranja-acerola",
    name: "Laranja com Acerola",
    description: "Mistura equilibrada de laranja e acerola",
    color: "#D9662E",
    sizes: [
      { id: "300", label: "300ml", price: 10.9 },
      { id: "500", label: "500ml", price: 14.9 },
      { id: "1000", label: "1L", price: 20.9 },
    ],
  },
  {
    id: "abacaxi-hortela",
    name: "Abacaxi com Hortelã",
    description: "Abacaxi refrescante com toque de hortelã",
    color: "#6FA33D",
    sizes: [
      { id: "300", label: "300ml", price: 11.9 },
      { id: "500", label: "500ml", price: 15.9 },
      { id: "1000", label: "1L", price: 22.9 },
    ],
  },
];

export const flavorById = Object.fromEntries(flavors.map((f) => [f.id, f])) as Record<FlavorId, Flavor>;

export function sizeById(flavorId: FlavorId, sizeId: SizeId): FlavorSize {
  const size = flavorById[flavorId].sizes.find((s) => s.id === sizeId);
  if (!size) throw new Error(`Unknown size ${sizeId} for flavor ${flavorId}`);
  return size;
}

export type OrderStatus = "novo" | "preparo" | "pronto" | "entregue";

export interface OrderItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

export interface Order {
  id: string;
  customer: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
}

export const statusFlow: OrderStatus[] = ["novo", "preparo", "pronto", "entregue"];

export const statusMeta: Record<OrderStatus, { label: string; color: string }> = {
  novo: { label: "Novo", color: "var(--status-novo)" },
  preparo: { label: "Em preparo", color: "var(--status-preparo)" },
  pronto: { label: "Pronto", color: "var(--status-pronto)" },
  entregue: { label: "Entregue", color: "var(--status-entregue)" },
};

export function orderTotal(items: OrderItem[]): number {
  return items.reduce((sum, item) => sum + sizeById(item.flavorId, item.sizeId).price * item.qty, 0);
}

export const initialOrders: Order[] = [
  {
    id: "P-101",
    customer: "Marina Alves",
    items: [{ flavorId: "laranja", sizeId: "500", qty: 2 }],
    total: orderTotal([{ flavorId: "laranja", sizeId: "500", qty: 2 }]),
    status: "preparo",
    createdAt: "09:12",
  },
  {
    id: "P-102",
    customer: "Diego Ferreira",
    items: [
      { flavorId: "acerola", sizeId: "300", qty: 1 },
      { flavorId: "abacaxi-hortela", sizeId: "1000", qty: 1 },
    ],
    total: orderTotal([
      { flavorId: "acerola", sizeId: "300", qty: 1 },
      { flavorId: "abacaxi-hortela", sizeId: "1000", qty: 1 },
    ]),
    status: "novo",
    createdAt: "09:24",
  },
  {
    id: "P-103",
    customer: "Bia Nogueira",
    items: [{ flavorId: "laranja-acerola", sizeId: "300", qty: 3 }],
    total: orderTotal([{ flavorId: "laranja-acerola", sizeId: "300", qty: 3 }]),
    status: "pronto",
    createdAt: "08:55",
  },
];
```

- [ ] **Step 2: Criar `src/lib/cart.ts`**

```ts
import type { FlavorId, SizeId } from "@/lib/data";

export type CartKey = `${FlavorId}__${SizeId}`;
export type Cart = Partial<Record<CartKey, number>>;

export function cartKey(flavorId: FlavorId, sizeId: SizeId): CartKey {
  return `${flavorId}__${sizeId}`;
}

export function parseCartKey(key: CartKey): { flavorId: FlavorId; sizeId: SizeId } {
  const [flavorId, sizeId] = key.split("__") as [FlavorId, SizeId];
  return { flavorId, sizeId };
}

export function cartEntries(cart: Cart): { flavorId: FlavorId; sizeId: SizeId; qty: number }[] {
  return (Object.entries(cart) as [CartKey, number][])
    .filter(([, qty]) => qty > 0)
    .map(([key, qty]) => ({ ...parseCartKey(key), qty }));
}

export function flavorQtyInCart(cart: Cart, flavorId: FlavorId): number {
  return cartEntries(cart).reduce((sum, entry) => (entry.flavorId === flavorId ? sum + entry.qty : sum), 0);
}
```

- [ ] **Step 3: Rodar o type-check e confirmar os erros esperados**

Run: `npx tsc --noEmit`
Expected: erros **apenas** nestes 3 pontos (todos por causa do campo `price` que não existe mais em `Flavor` — serão corrigidos nas próximas tasks):
- `src/components/FlavorCard.tsx` — `Property 'price' does not exist on type 'Flavor'`
- `src/components/CartSheet.tsx` — `Property 'price' does not exist on type 'Flavor'`
- `src/app/page.tsx` — `Property 'price' does not exist on type 'Flavor'`

Nenhum outro erro deve aparecer. Se aparecer erro em `src/lib/data.ts` ou `src/lib/cart.ts`, corrija antes de prosseguir.

- [ ] **Step 4: Commit**

```bash
git add src/lib/data.ts src/lib/cart.ts
git commit -m "feat: model flavor sizes and cart key helpers"
```

---

### Task 2: Ícone de seta (chevron)

**Files:**
- Modify: `src/components/icons.tsx:143` (fim do arquivo, após `TrashIcon`)

**Interfaces:**
- Produces: `function ChevronDownIcon({ className }: IconProps): React.JSX.Element`.
- Consumes: `type IconProps = { className?: string }` (já existe no topo do arquivo).

- [ ] **Step 1: Adicionar `ChevronDownIcon` ao final de `src/components/icons.tsx`**

Adicionar após a função `TrashIcon` (última função do arquivo):

```tsx
export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
```

- [ ] **Step 2: Rodar o type-check**

Run: `npx tsc --noEmit`
Expected: os mesmos 3 erros da Task 1 (nenhum novo, nenhum a menos).

- [ ] **Step 3: Commit**

```bash
git add src/components/icons.tsx
git commit -m "feat: add chevron icon for expandable flavor rows"
```

---

### Task 3: Componente `FlavorRow` e integração em `NewOrderView`

**Files:**
- Create: `src/components/FlavorRow.tsx`
- Delete: `src/components/FlavorCard.tsx`
- Modify: `src/components/NewOrderView.tsx` (reescrita completa do arquivo)

**Interfaces:**
- Consumes: `Flavor`, `SizeId` de `src/lib/data.ts`; `Cart`, `cartKey`, `flavorQtyInCart` de `src/lib/cart.ts`; `ChevronDownIcon`, `flavorIcons`, `MinusIcon`, `PlusIcon` de `src/components/icons.tsx`.
- Produces: `FlavorRow({ flavor, cart, onIncrement, onDecrement }: { flavor: Flavor; cart: Cart; onIncrement: (sizeId: SizeId) => void; onDecrement: (sizeId: SizeId) => void })`. `NewOrderView({ cart, onIncrement, onDecrement }: { cart: Cart; onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void; onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void })` — assinatura de `onIncrement`/`onDecrement` muda (antes recebiam só `flavorId`).

- [ ] **Step 1: Criar `src/components/FlavorRow.tsx`**

```tsx
"use client";

import { useState } from "react";
import type { Flavor, SizeId } from "@/lib/data";
import { cartKey, flavorQtyInCart, type Cart } from "@/lib/cart";
import { ChevronDownIcon, flavorIcons, MinusIcon, PlusIcon } from "@/components/icons";

interface FlavorRowProps {
  flavor: Flavor;
  cart: Cart;
  onIncrement: (sizeId: SizeId) => void;
  onDecrement: (sizeId: SizeId) => void;
}

export function FlavorRow({ flavor, cart, onIncrement, onDecrement }: FlavorRowProps) {
  const [expanded, setExpanded] = useState(false);
  const Icon = flavorIcons[flavor.id];
  const totalQty = flavorQtyInCart(cart, flavor.id);

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-brand-dark/5">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        aria-label={`${expanded ? "Recolher" : "Expandir"} ${flavor.name}`}
        className="flex w-full items-center gap-3 p-3"
      >
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: flavor.color }}
        >
          <Icon className="h-6 w-6" />
        </span>

        <span className="flex-1" />

        {totalQty > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-secondary px-1 text-[11px] font-semibold text-white">
            {totalQty}
          </span>
        )}

        <ChevronDownIcon
          className={`h-5 w-5 shrink-0 text-brand-ink/60 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4">
          <h3 className="font-display text-base leading-tight text-brand-dark">{flavor.name}</h3>
          <p className="mt-1 text-xs leading-snug text-brand-ink/80">{flavor.description}</p>

          <ul className="mt-3 space-y-2">
            {flavor.sizes.map((size) => {
              const qty = cart[cartKey(flavor.id, size.id)] ?? 0;
              return (
                <li key={size.id} className="flex items-center justify-between">
                  <span className="text-sm text-brand-dark">
                    {size.label}{" "}
                    <span className="text-brand-ink/60">· R$ {size.price.toFixed(2).replace(".", ",")}</span>
                  </span>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => onIncrement(size.id)}
                      aria-label={`Adicionar ${flavor.name} ${size.label}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform active:scale-90"
                      style={{ backgroundColor: flavor.color }}
                    >
                      <PlusIcon className="h-4 w-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 rounded-full bg-brand-cream px-1 py-1 ring-1 ring-brand-dark/10">
                      <button
                        type="button"
                        onClick={() => onDecrement(size.id)}
                        aria-label={`Remover ${flavor.name} ${size.label}`}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
                      >
                        <MinusIcon className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-4 text-center text-sm font-semibold text-brand-dark">{qty}</span>
                      <button
                        type="button"
                        onClick={() => onIncrement(size.id)}
                        aria-label={`Adicionar ${flavor.name} ${size.label}`}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Apagar `src/components/FlavorCard.tsx`**

```bash
rm src/components/FlavorCard.tsx
```

- [ ] **Step 3: Reescrever `src/components/NewOrderView.tsx`**

```tsx
import { flavors, type FlavorId, type SizeId } from "@/lib/data";
import type { Cart } from "@/lib/cart";
import { FlavorRow } from "@/components/FlavorRow";

interface NewOrderViewProps {
  cart: Cart;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
}

export function NewOrderView({ cart, onIncrement, onDecrement }: NewOrderViewProps) {
  return (
    <div className="px-4 pb-4 pt-2">
      <h1 className="font-display text-lg text-brand-dark">Monte o pedido</h1>
      <p className="mt-1 text-sm text-brand-ink/70">Escolha os sabores e a quantidade.</p>

      <div className="mt-4 flex flex-col gap-3">
        {flavors.map((flavor) => (
          <FlavorRow
            key={flavor.id}
            flavor={flavor}
            cart={cart}
            onIncrement={(sizeId) => onIncrement(flavor.id, sizeId)}
            onDecrement={(sizeId) => onDecrement(flavor.id, sizeId)}
          />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Rodar o type-check e confirmar os erros esperados**

Run: `npx tsc --noEmit`
Expected: o erro de `src/components/FlavorCard.tsx` some (arquivo apagado). Aparece um **novo** erro em `src/app/page.tsx` porque `NewOrderView` agora espera `cart: Cart` (chaves `` `${FlavorId}__${SizeId}` ``), mas `page.tsx` ainda passa `cart` no formato antigo (`Partial<Record<FlavorId, number>>`) — as chaves não são compatíveis. (`onIncrement`/`onDecrement` **não** geram erro aqui: uma função `(id: FlavorId) => void` é estruturalmente compatível com o tipo esperado `(flavorId: FlavorId, sizeId: SizeId) => void`, já que TypeScript permite passar uma função com menos parâmetros.) Erros esperados neste ponto:
- `src/components/CartSheet.tsx` — `Property 'price' does not exist on type 'Flavor'`
- `src/app/page.tsx` — `Property 'price' does not exist on type 'Flavor'` (linha do `cartTotal`)
- `src/app/page.tsx` — erro de tipo ao passar `cart` para `<NewOrderView>` (chaves incompatíveis com `Cart`)

- [ ] **Step 5: Commit**

```bash
git add -A -- src/components/FlavorRow.tsx src/components/NewOrderView.tsx src/components/FlavorCard.tsx
git commit -m "feat: replace flavor grid with expandable full-width rows"
```

---

### Task 4: `page.tsx` — carrinho por tamanho

**Files:**
- Modify: `src/app/page.tsx` (reescrita completa do arquivo)

**Interfaces:**
- Consumes: `Cart`, `cartEntries` de `src/lib/cart.ts`; `sizeById`, `flavorById`, `initialOrders`, `orderTotal`, `statusFlow`, `type FlavorId`, `type SizeId`, `type Order`, `type OrderStatus` de `src/lib/data.ts`.
- Produces: `increment(flavorId: FlavorId, sizeId: SizeId): void`; `decrement(flavorId: FlavorId, sizeId: SizeId): void` — passados como props para `NewOrderView` e `CartSheet` (Task 5 depende dessas assinaturas).

- [ ] **Step 1: Reescrever `src/app/page.tsx`**

```tsx
"use client";

import { useMemo, useState } from "react";
import {
  initialOrders,
  orderTotal,
  sizeById,
  statusFlow,
  type FlavorId,
  type Order,
  type OrderStatus,
  type SizeId,
} from "@/lib/data";
import { cartEntries, cartKey, type Cart } from "@/lib/cart";
import { NewOrderView } from "@/components/NewOrderView";
import { OrdersPanel } from "@/components/OrdersPanel";
import { CartBar } from "@/components/CartBar";
import { CartSheet } from "@/components/CartSheet";
import { TabBar, type Tab } from "@/components/TabBar";

export default function Home() {
  const [tab, setTab] = useState<Tab>("novo");
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [nextOrderNumber, setNextOrderNumber] = useState(104);

  const increment = (flavorId: FlavorId, sizeId: SizeId) => {
    const key = cartKey(flavorId, sizeId);
    setCart((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
  };

  const decrement = (flavorId: FlavorId, sizeId: SizeId) => {
    const key = cartKey(flavorId, sizeId);
    setCart((current) => {
      const qty = (current[key] ?? 0) - 1;
      const next = { ...current };
      if (qty <= 0) {
        delete next[key];
      } else {
        next[key] = qty;
      }
      return next;
    });
  };

  const entries = useMemo(() => cartEntries(cart), [cart]);
  const cartCount = useMemo(() => entries.reduce((sum, entry) => sum + entry.qty, 0), [entries]);
  const cartTotal = useMemo(
    () => entries.reduce((sum, entry) => sum + sizeById(entry.flavorId, entry.sizeId).price * entry.qty, 0),
    [entries],
  );
  const pendingCount = useMemo(
    () => orders.filter((order) => order.status !== "entregue").length,
    [orders],
  );

  const handleConfirm = (customer: string) => {
    const items = entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty }));
    const newOrder: Order = {
      id: `P-${nextOrderNumber}`,
      customer,
      items,
      total: orderTotal(items),
      status: "novo",
      createdAt: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };

    setOrders((current) => [newOrder, ...current]);
    setNextOrderNumber((current) => current + 1);
    setCart({});
    setCartOpen(false);
    setTab("pedidos");
  };

  const advanceStatus = (id: string) =>
    setOrders((current) =>
      current.map((order) => {
        if (order.id !== id) return order;
        const idx = statusFlow.indexOf(order.status);
        const nextStatus: OrderStatus = statusFlow[Math.min(idx + 1, statusFlow.length - 1)];
        return { ...order, status: nextStatus };
      }),
    );

  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
      <header className="px-4 pb-2 pt-6">
        <p className="font-display text-2xl text-brand-dark">Popy</p>
        <p className="text-sm text-brand-ink/70">Painel de Pedidos</p>
      </header>

      {tab === "novo" ? (
        <NewOrderView cart={cart} onIncrement={increment} onDecrement={decrement} />
      ) : (
        <OrdersPanel orders={orders} onAdvance={advanceStatus} />
      )}

      {tab === "novo" && !cartOpen && <CartBar count={cartCount} total={cartTotal} onOpen={() => setCartOpen(true)} />}

      {cartOpen && (
        <CartSheet
          cart={cart}
          total={cartTotal}
          onIncrement={increment}
          onDecrement={decrement}
          onClose={() => setCartOpen(false)}
          onConfirm={handleConfirm}
        />
      )}

      <TabBar active={tab} onChange={setTab} pedidosCount={pendingCount} />
    </div>
  );
}
```

- [ ] **Step 2: Rodar o type-check e confirmar os erros esperados**

Run: `npx tsc --noEmit`
Expected: `CartSheet` ainda não foi atualizado, então aparecem erros em dois lugares:
- `src/components/CartSheet.tsx` — `Property 'price' does not exist on type 'Flavor'` (erro interno, já existia)
- `src/app/page.tsx` — erro de tipo na chamada `<CartSheet cart={cart} onIncrement={increment} onDecrement={decrement} ... />`: `cart` tem chaves `` `${FlavorId}__${SizeId}` `` incompatíveis com o `Partial<Record<FlavorId, number>>` que `CartSheet` ainda espera, e `increment`/`decrement` agora exigem 2 argumentos (`flavorId`, `sizeId`) mas `CartSheet` só chama com 1 — TypeScript não permite passar uma função que exige mais parâmetros do que o tipo alvo declara.

- [ ] **Step 3: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: track cart quantities per flavor size"
```

---

### Task 5: `CartSheet` — sacola por tamanho

**Files:**
- Modify: `src/components/CartSheet.tsx` (reescrita completa do arquivo)

**Interfaces:**
- Consumes: `Cart`, `cartEntries` de `src/lib/cart.ts`; `flavorById`, `sizeById`, `type FlavorId`, `type SizeId` de `src/lib/data.ts`; `CloseIcon`, `flavorIcons`, `MinusIcon`, `PlusIcon`, `TrashIcon` de `src/components/icons.tsx`.
- Produces: `CartSheet({ cart, total, onIncrement, onDecrement, onClose, onConfirm })` com `onIncrement`/`onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void` — mesma assinatura já produzida por `page.tsx` na Task 4.

- [ ] **Step 1: Reescrever `src/components/CartSheet.tsx`**

```tsx
"use client";

import { useState } from "react";
import { flavorById, sizeById, type FlavorId, type SizeId } from "@/lib/data";
import { cartEntries, type Cart } from "@/lib/cart";
import { CloseIcon, flavorIcons, MinusIcon, PlusIcon, TrashIcon } from "@/components/icons";

interface CartSheetProps {
  cart: Cart;
  total: number;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onClose: () => void;
  onConfirm: (customer: string) => void;
}

export function CartSheet({ cart, total, onIncrement, onDecrement, onClose, onConfirm }: CartSheetProps) {
  const [customer, setCustomer] = useState("");
  const entries = cartEntries(cart);
  const canConfirm = entries.length > 0 && customer.trim() !== "";

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <button
        type="button"
        aria-label="Fechar sacola"
        onClick={onClose}
        className="absolute inset-0 bg-brand-dark/40"
      />

      <div className="relative z-10 max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Sua sacola</h2>
          <button type="button" onClick={onClose} aria-label="Fechar sacola">
            <CloseIcon className="h-5 w-5 text-brand-ink" />
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="mt-6 text-sm text-brand-ink/70">Sua sacola está vazia.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {entries.map(({ flavorId, sizeId, qty }) => {
              const flavor = flavorById[flavorId];
              const size = sizeById(flavorId, sizeId);
              const Icon = flavorIcons[flavorId];
              return (
                <li key={`${flavorId}__${sizeId}`} className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: flavor.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-brand-dark">
                      {flavor.name} · {size.label}
                    </p>
                    <p className="text-xs text-brand-ink/70">R$ {size.price.toFixed(2).replace(".", ",")}</p>
                  </div>
                  <div className="flex items-center gap-2 rounded-full bg-brand-cream px-1 py-1 ring-1 ring-brand-dark/10">
                    <button
                      type="button"
                      onClick={() => onDecrement(flavorId, sizeId)}
                      aria-label={`Remover ${flavor.name} ${size.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
                    >
                      {qty === 1 ? <TrashIcon className="h-3.5 w-3.5" /> : <MinusIcon className="h-3.5 w-3.5" />}
                    </button>
                    <span className="w-4 text-center text-sm font-semibold text-brand-dark">{qty}</span>
                    <button
                      type="button"
                      onClick={() => onIncrement(flavorId, sizeId)}
                      aria-label={`Adicionar ${flavor.name} ${size.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 border-t border-brand-dark/10 pt-4">
          <label className="text-xs font-semibold text-brand-ink" htmlFor="customer-name">
            Nome do cliente
          </label>
          <input
            id="customer-name"
            value={customer}
            onChange={(event) => setCustomer(event.target.value)}
            placeholder="Quem está pedindo?"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(customer.trim())}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          Finalizar pedido
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Rodar o type-check e confirmar build 100% limpo**

Run: `npx tsc --noEmit`
Expected: **nenhum erro** (saída vazia / exit code 0). Este é o primeiro ponto do plano em que o projeto inteiro volta a compilar sem erros.

- [ ] **Step 3: Rodar o lint**

Run: `npm run lint`
Expected: sem erros.

- [ ] **Step 4: Verificação manual no navegador**

```bash
npm run dev
```

Abra `http://localhost:3000`, na aba "Novo pedido":
- Confirme que cada sabor aparece como uma linha full-width com ícone à esquerda e seta à direita, sem nome visível.
- Toque na linha da Laranja: deve expandir mostrando nome, descrição e 3 tamanhos (300ml R$ 9,90 / 500ml R$ 13,90 / 1L R$ 19,90), cada um com botão "+".
- Toque em "+" no 500ml: deve virar `[- 1 +]`, e a linha fechada da Laranja (se você recolher) deve mostrar um badge "1" ao lado da seta.
- Abra outro sabor (ex: Acerola) sem fechar a Laranja: as duas devem continuar expandidas simultaneamente.
- Abra a sacola (barra inferior): deve mostrar "Laranja · 500ml" com o preço e quantidade corretos.
- Finalize um pedido e confira, na aba "Pedidos", que o item aparece (mesmo sem o tamanho ainda — isso é corrigido na Task 6).

Pare o servidor (`Ctrl+C`) depois de verificar.

- [ ] **Step 5: Commit**

```bash
git add src/components/CartSheet.tsx
git commit -m "feat: show size label and per-size stepper in cart sheet"
```

---

### Task 6: `OrderCard` — exibir tamanho nos itens do pedido

**Files:**
- Modify: `src/components/OrderCard.tsx:35-52`

**Interfaces:**
- Consumes: `sizeById` de `src/lib/data.ts` (novo import); `flavorById`, `statusFlow`, `statusMeta`, `type Order` (já importados).
- Produces: nenhuma interface nova consumida por outras tasks — última task do plano.

- [ ] **Step 1: Atualizar o import no topo de `src/components/OrderCard.tsx`**

Trocar:

```ts
import { flavorById, statusFlow, statusMeta, type Order } from "@/lib/data";
```

por:

```ts
import { flavorById, sizeById, statusFlow, statusMeta, type Order } from "@/lib/data";
```

- [ ] **Step 2: Atualizar a lista de itens (linhas 35-52) para mostrar o tamanho e corrigir a `key`**

Trocar o bloco:

```tsx
      <ul className="mt-3 space-y-1.5">
        {order.items.map((item) => {
          const flavor = flavorById[item.flavorId];
          const Icon = flavorIcons[item.flavorId];
          return (
            <li key={item.flavorId} className="flex items-center gap-2 text-sm text-brand-ink">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: flavor.color }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1">{flavor.name}</span>
              <span className="font-semibold text-brand-dark">x{item.qty}</span>
            </li>
          );
        })}
      </ul>
```

por:

```tsx
      <ul className="mt-3 space-y-1.5">
        {order.items.map((item) => {
          const flavor = flavorById[item.flavorId];
          const size = sizeById(item.flavorId, item.sizeId);
          const Icon = flavorIcons[item.flavorId];
          return (
            <li key={`${item.flavorId}-${item.sizeId}`} className="flex items-center gap-2 text-sm text-brand-ink">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: flavor.color }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1">
                {flavor.name} · {size.label}
              </span>
              <span className="font-semibold text-brand-dark">x{item.qty}</span>
            </li>
          );
        })}
      </ul>
```

- [ ] **Step 3: Rodar o type-check e o lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros em nenhum dos dois comandos.

- [ ] **Step 4: Verificação manual no navegador**

```bash
npm run dev
```

Abra `http://localhost:3000`, vá para a aba "Pedidos" e confirme que os pedidos mock (P-101, P-102, P-103) mostram o tamanho junto ao nome do sabor (ex: "Laranja · 500ml — x2"). Finalize um novo pedido pela aba "Novo pedido" e confirme que ele aparece corretamente em "Pedidos" com o tamanho certo. Pare o servidor (`Ctrl+C`).

- [ ] **Step 5: Commit**

```bash
git add src/components/OrderCard.tsx
git commit -m "feat: show size label on order items"
```

---

## Spec Coverage Check

- Modelo de dados / preços por tamanho (spec §1) → Task 1.
- Linha fechada: ícone esquerda + seta direita, sem nome (spec §2) → Task 3 (`FlavorRow`).
- Badge de quantidade no estado fechado (aprovado na conversa) → Task 3.
- Linha expandida: nome, descrição, tamanhos com stepper (spec §2) → Task 3.
- Múltiplas linhas expandidas simultaneamente (spec §2) → Task 3 (`useState` local, sem coordenação entre linhas).
- Lista vertical full-width substituindo grid 2 colunas (spec §2) → Task 3 (`NewOrderView`).
- Carrinho por `(flavorId, sizeId)` (spec §3) → Tasks 1, 4.
- `CartBar` sem mudanças (spec §3) → confirmado, nenhuma task o modifica.
- `CartSheet` mostrando tamanho (spec §3) → Task 5.
- `OrderItem`/`OrderCard` com `sizeId` e exibição de tamanho (spec §3) → Tasks 1, 6.
