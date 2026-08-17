"use client";

import { useEffect, useMemo, useState } from "react";
import { sizeById, type DeliveryAddress, type FlavorId, type Order, type SizeId } from "@/lib/data";
import { cartEntries, cartKey, type Cart } from "@/lib/cart";
import { NewOrderView } from "@/components/NewOrderView";
import { OrdersPanel } from "@/components/OrdersPanel";
import { CartBar } from "@/components/CartBar";
import { CartSheet } from "@/components/CartSheet";
import { TabBar, type Tab } from "@/components/TabBar";
import { AuthScreen } from "@/components/AuthScreen";
import { Logo } from "@/components/Logo";
import { LogoutIcon } from "@/components/icons";
import { authClient } from "@/lib/auth-client";

export default function Home() {
  const { data: session, isPending } = authClient.useSession();
  const [tab, setTab] = useState<Tab>("novo");
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    fetch("/api/orders")
      .then((response) => response.json())
      .then((data) => setOrders(data.orders))
      .catch(() => setOrdersError("Não foi possível carregar os pedidos."));
  }, [session]);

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
    () => (orders ?? []).filter((order) => order.status !== "entregue").length,
    [orders],
  );

  const handleConfirm = async (customer: string, delivery: DeliveryAddress) => {
    setConfirmError(null);
    const items = entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty }));
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endCustomerName: customer, items, delivery }),
      });
      if (!response.ok) {
        const body = await response.json();
        setConfirmError(body.message ?? "Não foi possível criar o pedido.");
        return;
      }
      const { order } = await response.json();
      setOrders((current) => [order, ...(current ?? [])]);
      setCart({});
      setCartOpen(false);
      setTab("pedidos");
    } catch {
      setConfirmError("Não foi possível criar o pedido. Verifique sua conexão.");
    }
  };

  const advanceStatus = async (id: string) => {
    const response = await fetch(`/api/orders/${id}/advance`, { method: "PATCH" });
    if (!response.ok) return;
    const { order } = await response.json();
    setOrders((current) => (current ?? []).map((existing) => (existing.id === id ? order : existing)));
  };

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
        <Logo className="h-10 w-auto" />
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
        <Logo className="h-10 w-auto" />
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

  const initialAddress: DeliveryAddress = {
    zipCode: session.user.zipCode,
    street: session.user.street,
    number: session.user.number,
    neighborhood: session.user.neighborhood,
    city: session.user.city,
    state: session.user.state,
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
      <header className="flex items-center justify-between px-4 pb-2 pt-6">
        <div>
          <Logo className="h-8 w-auto" />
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
      ) : orders === null ? (
        <p className="px-4 pt-6 text-sm text-brand-ink/70">{ordersError ?? "Carregando pedidos..."}</p>
      ) : (
        <OrdersPanel orders={orders} onAdvance={advanceStatus} />
      )}

      {tab === "novo" && !cartOpen && <CartBar count={cartCount} total={cartTotal} onOpen={() => setCartOpen(true)} />}

      {cartOpen && (
        <CartSheet
          cart={cart}
          total={cartTotal}
          error={confirmError}
          initialAddress={initialAddress}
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
