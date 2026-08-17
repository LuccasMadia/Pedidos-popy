"use client";

import { useState } from "react";
import { flavorById, sizeById, type DeliveryAddress, type FlavorId, type SizeId } from "@/lib/data";
import { cartEntries, type Cart } from "@/lib/cart";
import { CloseIcon, flavorIcons, MinusIcon, PlusIcon, TrashIcon } from "@/components/icons";

interface CartSheetProps {
  cart: Cart;
  total: number;
  error: string | null;
  initialAddress: DeliveryAddress;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onRemove: (flavorId: FlavorId, sizeId: SizeId) => void;
  onClose: () => void;
  onConfirm: (customer: string, delivery: DeliveryAddress) => void;
}

export function CartSheet({
  cart,
  total,
  error,
  initialAddress,
  onIncrement,
  onDecrement,
  onRemove,
  onClose,
  onConfirm,
}: CartSheetProps) {
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState<DeliveryAddress>(initialAddress);
  const entries = cartEntries(cart);
  const canConfirm =
    entries.length > 0 &&
    customer.trim() !== "" &&
    Object.values(address).every((value) => value.trim() !== "");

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
                      aria-label={`Diminuir ${flavor.name} ${size.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
                    >
                      <MinusIcon className="h-3.5 w-3.5" />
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
                  <button
                    type="button"
                    onClick={() => onRemove(flavorId, sizeId)}
                    aria-label={`Excluir ${flavor.name} ${size.label} da sacola`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-brand-ink/50 active:scale-90"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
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

        <div className="mt-4 border-t border-brand-dark/10 pt-4">
          <p className="text-xs font-semibold text-brand-ink">Endereço de entrega</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <input
              value={address.zipCode}
              onChange={(event) => setAddress((current) => ({ ...current, zipCode: event.target.value }))}
              placeholder="CEP"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.number}
              onChange={(event) => setAddress((current) => ({ ...current, number: event.target.value }))}
              placeholder="Número"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.street}
              onChange={(event) => setAddress((current) => ({ ...current, street: event.target.value }))}
              placeholder="Rua"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.neighborhood}
              onChange={(event) => setAddress((current) => ({ ...current, neighborhood: event.target.value }))}
              placeholder="Bairro"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.city}
              onChange={(event) => setAddress((current) => ({ ...current, city: event.target.value }))}
              placeholder="Cidade"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.state}
              onChange={(event) => setAddress((current) => ({ ...current, state: event.target.value }))}
              placeholder="UF"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(customer.trim(), address)}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          Finalizar pedido
        </button>
      </div>
    </div>
  );
}
