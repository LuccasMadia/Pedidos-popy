"use client";

import { useEffect, useState } from "react";
import { flavorById, sizeById, statusFlow, statusMeta, type DeliveryAddress, type FlavorId, type OrderSource, type OrderStatus, type SizeId } from "@/lib/data";
import { AdminNewOrderForm } from "@/components/admin/AdminNewOrderForm";
import { AdminProductionReport } from "@/components/admin/AdminProductionReport";
import { AdminDeliverModal } from "@/components/admin/AdminDeliverModal";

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
  source: OrderSource;
  deliveryAddress: DeliveryAddress;
}

const filters: { id: OrderStatus | "todos"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "novo", label: "Novo" },
  { id: "preparo", label: "Em preparo" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
];

const sourceBadgeMeta: Record<OrderSource, { label: string; className: string }> = {
  site: { label: "Site", className: "bg-sky-100 text-sky-700" },
  manual: { label: "Manual", className: "bg-violet-100 text-violet-700" },
};

export function AdminOrdersPanel() {
  const [filter, setFilter] = useState<OrderStatus | "todos">("todos");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [showProduction, setShowProduction] = useState(false);
  const [deliveringOrder, setDeliveringOrder] = useState<AdminOrder | null>(null);

  const load = (status: OrderStatus | "todos") => {
    const query = status === "todos" ? "" : `?status=${status}`;
    fetch(`/api/admin/orders${query}`)
      .then((response) => response.json())
      .then((data) => setOrders(data.orders))
      .catch(() => setError("Não foi possível carregar os pedidos."));
  };

  useEffect(() => {
    load(filter);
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

  const handleStatusChange = (order: AdminOrder, next: OrderStatus) => {
    if (next === "entregue") {
      setDeliveringOrder(order);
      return;
    }
    updateStatus(order.id, next);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <button
          type="button"
          onClick={() => setShowProduction(true)}
          className="shrink-0 rounded-full bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
        >
          Gerar produção do dia
        </button>
        <button
          type="button"
          onClick={() => setShowNewOrder(true)}
          className="shrink-0 rounded-full bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
        >
          Novo pedido
        </button>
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
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${sourceBadgeMeta[order.source].className}`}
                >
                  {sourceBadgeMeta[order.source].label}
                </span>
              </div>
              <select
                value={order.status}
                onChange={(event) => handleStatusChange(order, event.target.value as OrderStatus)}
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

            <p className="mt-2 text-xs text-brand-ink/60">
              Entregar em: {order.deliveryAddress.street}, {order.deliveryAddress.number} · {order.deliveryAddress.neighborhood} ·{" "}
              {order.deliveryAddress.city}/{order.deliveryAddress.state} · CEP {order.deliveryAddress.zipCode}
            </p>

            <p className="mt-3 border-t border-brand-dark/5 pt-3 font-display text-sm text-brand-dark">
              R$ {order.total.toFixed(2).replace(".", ",")}
            </p>
          </div>
        ))}
      </div>

      {showNewOrder && (
        <AdminNewOrderForm
          onClose={() => setShowNewOrder(false)}
          onCreated={() => {
            setShowNewOrder(false);
            load(filter);
          }}
        />
      )}

      {showProduction && (
        <AdminProductionReport
          onClose={() => setShowProduction(false)}
          onConfirmed={() => {
            setShowProduction(false);
            load(filter);
          }}
        />
      )}

      {deliveringOrder && (
        <AdminDeliverModal
          order={deliveringOrder}
          onClose={() => setDeliveringOrder(null)}
          onDelivered={() => {
            setDeliveringOrder(null);
            load(filter);
          }}
        />
      )}
    </div>
  );
}
