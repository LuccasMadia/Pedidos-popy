import { flavors, type FlavorId } from "@/lib/data";
import { FlavorCard } from "@/components/FlavorCard";

interface NewOrderViewProps {
  cart: Partial<Record<FlavorId, number>>;
  onIncrement: (id: FlavorId) => void;
  onDecrement: (id: FlavorId) => void;
}

export function NewOrderView({ cart, onIncrement, onDecrement }: NewOrderViewProps) {
  return (
    <div className="px-4 pb-4 pt-2">
      <h1 className="font-display text-lg text-brand-dark">Monte o pedido</h1>
      <p className="mt-1 text-sm text-brand-ink/70">Escolha os sabores e a quantidade.</p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {flavors.map((flavor) => (
          <FlavorCard
            key={flavor.id}
            flavor={flavor}
            qty={cart[flavor.id] ?? 0}
            onIncrement={() => onIncrement(flavor.id)}
            onDecrement={() => onDecrement(flavor.id)}
          />
        ))}
      </div>
    </div>
  );
}
