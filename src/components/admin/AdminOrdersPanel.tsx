"use client";

import { useEffect, useState } from "react";
import { flavorById, sizeById, statusFlow, statusMeta, type FlavorId, type OrderStatus, type SizeId } from "@/lib/data";

interface AdminOrderItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

interface AdminOrder {
  id: string;
  customer: string;
  companyName: string;
  items: AdminOrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
}

const filters: { id: OrderStatus | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "novo", label: "Novo" },
  { id: "preparo", label: "Em preparo" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
];

export function AdminOrdersPanel() {
  const [filter, setFilter] = useState<OrderStatus | "todos">("todos");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = filter === "todos" ? "" : `?status=${filter}`;
    fetch(`/api/admin/orders${query}`)
      .then((response) => response.json())
      .then((data) => setOrders(data.orders))
      .catch(() => setError("Não foi possível carregar os pedidos."));
  }, [filter]);

  const selectFilter = (next: OrderStatus | "todos") => {
    setOrders(null);
    setError(null);
    setFilter(next);
  };

  const updateStatus = async (id: string, status: OrderStatus) => {
    const response = await fetch(`/api/admin/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) return;
    const { order } = await response.json();
    setOrders((current) => (current ? current.map((existing) => (existing.id === id ? order : existing)) : current));
  };

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {filters.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => selectFilter(option.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
              filter === option.id ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {orders === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}
      {orders !== null && orders.length === 0 && (
        <p className="mt-4 text-sm text-brand-ink/70">Nenhum pedido por aqui.</p>
      )}

      <div className="mt-4 space-y-3">
        {orders?.map((order) => (
          <div key={order.id} className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-display text-base text-brand-dark">{order.companyName}</p>
                <p className="text-xs text-brand-ink/60">
                  {order.id} · Cliente final: {order.customer} · {order.createdAt}
                </p>
              </div>
              <select
                value={order.status}
                onChange={(event) => updateStatus(order.id, event.target.value as OrderStatus)}
                className="rounded-full px-3 py-1 text-xs font-semibold text-white outline-none"
                style={{ backgroundColor: statusMeta[order.status].color }}
              >
                {statusFlow.map((status) => (
                  <option key={status} value={status}>
                    {statusMeta[status].label}
                  </option>
                ))}
              </select>
            </div>

            <ul className="mt-3 space-y-1 text-sm text-brand-ink">
              {order.items.map((item) => (
                <li key={`${item.flavorId}-${item.sizeId}`}>
                  {flavorById[item.flavorId].name} · {sizeById(item.flavorId, item.sizeId).label} × {item.qty}
                </li>
              ))}
            </ul>

            <p className="mt-3 border-t border-brand-dark/5 pt-3 font-display text-sm text-brand-dark">
              R$ {order.total.toFixed(2).replace(".", ",")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
