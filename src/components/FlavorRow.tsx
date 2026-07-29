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
