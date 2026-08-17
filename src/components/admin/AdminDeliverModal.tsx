"use client";

import { useState } from "react";
import { flavors, orderTotal, sizeById, type FlavorId, type SizeId } from "@/lib/data";

interface DeliverableItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

interface DeliverableOrder {
  id: string;
  customer: string;
  items: DeliverableItem[];
}

interface AdminDeliverModalProps {
  order: DeliverableOrder;
  onClose: () => void;
  onDelivered: () => void;
}

export function AdminDeliverModal({ order, onClose, onDelivered }: AdminDeliverModalProps) {
  const [items, setItems] = useState<DeliverableItem[]>(order.items);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setQty = (flavorId: FlavorId, sizeId: SizeId, qty: number) => {
    setItems((current) => {
      const exists = current.some((item) => item.flavorId === flavorId && item.sizeId === sizeId);
      if (qty <= 0) {
        return current.filter((item) => !(item.flavorId === flavorId && item.sizeId === sizeId));
      }
      if (exists) {
        return current.map((item) => (item.flavorId === flavorId && item.sizeId === sizeId ? { ...item, qty } : item));
      }
      return [...current, { flavorId, sizeId, qty }];
    });
  };

  const qtyFor = (flavorId: FlavorId, sizeId: SizeId) =>
    items.find((item) => item.flavorId === flavorId && item.sizeId === sizeId)?.qty ?? 0;

  const total = orderTotal(items);

  const confirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}/deliver`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível confirmar a entrega.");
        return;
      }
      onDelivered();
    } catch {
      setError("Não foi possível confirmar a entrega. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Confirmar entrega · {order.id}</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>
        <p className="mt-1 text-xs text-brand-ink/60">
          Ajuste as quantidades se o cliente pediu mais (ou menos) na hora da entrega.
        </p>

        <div className="mt-4 space-y-3">
          {flavors.map((flavor) => (
            <div key={flavor.id} className="rounded-2xl bg-brand-cream p-3">
              <p className="text-sm font-semibold text-brand-dark">{flavor.name}</p>
              <ul className="mt-2 space-y-2">
                {flavor.sizes.map((size) => {
                  const qty = qtyFor(flavor.id, size.id);
                  return (
                    <li key={size.id} className="flex items-center justify-between">
                      <span className="text-sm text-brand-ink">{size.label}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQty(flavor.id, size.id, qty - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-brand-dark ring-1 ring-brand-dark/10 active:scale-90"
                        >
                          −
                        </button>
                        <span className="w-5 text-center text-sm font-semibold text-brand-dark">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(flavor.id, size.id, qty + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-brand-dark ring-1 ring-brand-dark/10 active:scale-90"
                        >
                          +
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-brand-dark/10 pt-3">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={items.length === 0 || submitting}
          onClick={confirm}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Confirmando..." : "Confirmar entrega"}
        </button>
      </div>
    </div>
  );
}
