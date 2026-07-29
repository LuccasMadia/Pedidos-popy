import type { Order } from "@/lib/data";
import { OrderCard } from "@/components/OrderCard";

interface OrdersPanelProps {
  orders: Order[];
  onAdvance: (id: string) => void;
}

export function OrdersPanel({ orders, onAdvance }: OrdersPanelProps) {
  return (
    <div className="px-4 pb-4 pt-2">
      <h1 className="font-display text-lg text-brand-dark">Pedidos</h1>
      <p className="mt-1 text-sm text-brand-ink/70">Acompanhe o status de cada pedido.</p>

      {orders.length === 0 ? (
        <p className="mt-10 text-center text-sm text-brand-ink/70">Nenhum pedido por aqui ainda.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} onAdvance={() => onAdvance(order.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
