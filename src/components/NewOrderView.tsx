"use client";

import { useState } from "react";
import { flavors, type FlavorId, type SizeId } from "@/lib/data";
import type { Cart } from "@/lib/cart";
import { FlavorRow } from "@/components/FlavorRow";

interface NewOrderViewProps {
  cart: Cart;
  onIncrement: (flavorId: FlavorId, sizeId: SizeId) => void;
  onDecrement: (flavorId: FlavorId, sizeId: SizeId) => void;
}

export function NewOrderView({ cart, onIncrement, onDecrement }: NewOrderViewProps) {
  const [expandedFlavorId, setExpandedFlavorId] = useState<FlavorId | null>(null);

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
            expanded={expandedFlavorId === flavor.id}
            onToggle={() => setExpandedFlavorId((current) => (current === flavor.id ? null : flavor.id))}
            onIncrement={(sizeId) => onIncrement(flavor.id, sizeId)}
            onDecrement={(sizeId) => onDecrement(flavor.id, sizeId)}
          />
        ))}
      </div>
    </div>
  );
}
