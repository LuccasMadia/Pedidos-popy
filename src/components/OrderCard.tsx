import { flavorById, sizeById, statusFlow, statusMeta, type Order } from "@/lib/data";
import { CheckIcon, ClockIcon, flavorIcons } from "@/components/icons";

interface OrderCardProps {
  order: Order;
  onAdvance: () => void;
}

export function OrderCard({ order, onAdvance }: OrderCardProps) {
  const meta = statusMeta[order.status];
  const isLast = order.status === "entregue";
  const nextStatus = statusFlow[statusFlow.indexOf(order.status) + 1];

  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-brand-dark/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-brand-dark">{order.customer}</p>
          <p className="text-xs text-brand-ink/60">
            {order.id} · {order.createdAt}
          </p>
        </div>
        <span
          className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white"
          style={{ backgroundColor: meta.color }}
        >
          {order.status === "preparo" && <ClockIcon className="h-3.5 w-3.5" />}
          {(order.status === "pronto" || order.status === "entregue") && (
            <CheckIcon className="h-3.5 w-3.5" />
          )}
          {meta.label}
        </span>
      </div>

      <ul className="mt-3 space-y-1.5">
        {order.items.map((item) => {
          const flavor = flavorById[item.flavorId];
          const size = sizeById(item.flavorId, item.sizeId);
          const Icon = flavorIcons[item.flavorId];
          return (
            <li key={`${item.flavorId}-${item.sizeId}`} className="flex items-center gap-2 text-sm text-brand-ink">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: flavor.color }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1">
                {flavor.name} · {size.label}
              </span>
              <span className="font-semibold text-brand-dark">x{item.qty}</span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-brand-dark/5 pt-3">
        <span className="font-display text-sm text-brand-dark">
          R$ {order.total.toFixed(2).replace(".", ",")}
        </span>
        {!isLast && (
          <button
            type="button"
            onClick={onAdvance}
            className="rounded-full bg-brand-dark px-4 py-2 text-xs font-semibold text-white transition-transform active:scale-95"
          >
            Marcar como {statusMeta[nextStatus].label}
          </button>
        )}
      </div>
    </div>
  );
}
