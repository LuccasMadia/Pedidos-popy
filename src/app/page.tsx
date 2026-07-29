"use client";

import { useMemo, useState } from "react";
import { flavorById, initialOrders, orderTotal, statusFlow, type FlavorId, type Order, type OrderStatus } from "@/lib/data";
import { NewOrderView } from "@/components/NewOrderView";
import { OrdersPanel } from "@/components/OrdersPanel";
import { CartBar } from "@/components/CartBar";
import { CartSheet } from "@/components/CartSheet";
import { TabBar, type Tab } from "@/components/TabBar";

export default function Home() {
  const [tab, setTab] = useState<Tab>("novo");
  const [cart, setCart] = useState<Partial<Record<FlavorId, number>>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [nextOrderNumber, setNextOrderNumber] = useState(104);

  const increment = (id: FlavorId) =>
    setCart((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }));

  const decrement = (id: FlavorId) =>
    setCart((current) => {
      const qty = (current[id] ?? 0) - 1;
      const next = { ...current };
      if (qty <= 0) {
        delete next[id];
      } else {
        next[id] = qty;
      }
      return next;
    });

  const cartEntries = useMemo(
    () => (Object.entries(cart) as [FlavorId, number][]).filter(([, qty]) => qty > 0),
    [cart],
  );
  const cartCount = useMemo(() => cartEntries.reduce((sum, [, qty]) => sum + qty, 0), [cartEntries]);
  const cartTotal = useMemo(
    () => cartEntries.reduce((sum, [id, qty]) => sum + flavorById[id].price * qty, 0),
    [cartEntries],
  );
  const pendingCount = useMemo(
    () => orders.filter((order) => order.status !== "entregue").length,
    [orders],
  );

  const handleConfirm = (customer: string) => {
    const items = cartEntries.map(([flavorId, qty]) => ({ flavorId, qty }));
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
