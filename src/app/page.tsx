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
import { AuthScreen } from "@/components/AuthScreen";
import { LogoutIcon } from "@/components/icons";
import { authClient } from "@/lib/auth-client";

export default function Home() {
  const { data: session, isPending } = authClient.useSession();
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

  const remove = (flavorId: FlavorId, sizeId: SizeId) => {
    const key = cartKey(flavorId, sizeId);
    setCart((current) => {
      const next = { ...current };
      delete next[key];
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

  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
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
          onRemove={remove}
          onClose={() => setCartOpen(false)}
          onConfirm={handleConfirm}
        />
      )}

      <TabBar active={tab} onChange={setTab} pedidosCount={pendingCount} />
    </div>
  );
}
