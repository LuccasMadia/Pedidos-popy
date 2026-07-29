import type { Flavor } from "@/lib/data";
import { flavorIcons, MinusIcon, PlusIcon } from "@/components/icons";

interface FlavorCardProps {
  flavor: Flavor;
  qty: number;
  onIncrement: () => void;
  onDecrement: () => void;
}

export function FlavorCard({ flavor, qty, onIncrement, onDecrement }: FlavorCardProps) {
  const Icon = flavorIcons[flavor.id];

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-brand-dark/5">
      <div className="flex h-24 items-center justify-center" style={{ backgroundColor: flavor.color }}>
        <Icon className="h-10 w-10 text-white" />
      </div>
      <div className="p-4">
        <h3 className="font-display text-base leading-tight text-brand-dark">{flavor.name}</h3>
        <p className="mt-1 text-xs leading-snug text-brand-ink/80">{flavor.description}</p>

        <div className="mt-3 flex items-center justify-between">
          <span className="font-display text-sm text-brand-dark">
            R$ {flavor.price.toFixed(2).replace(".", ",")}
          </span>

          {qty === 0 ? (
            <button
              type="button"
              onClick={onIncrement}
              aria-label={`Adicionar ${flavor.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform active:scale-90"
              style={{ backgroundColor: flavor.color }}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-full bg-brand-cream px-1 py-1 ring-1 ring-brand-dark/10">
              <button
                type="button"
                onClick={onDecrement}
                aria-label={`Remover ${flavor.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
              >
                <MinusIcon className="h-3.5 w-3.5" />
              </button>
              <span className="w-4 text-center text-sm font-semibold text-brand-dark">{qty}</span>
              <button
                type="button"
                onClick={onIncrement}
                aria-label={`Adicionar ${flavor.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-full text-brand-dark active:scale-90"
              >
                <PlusIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
