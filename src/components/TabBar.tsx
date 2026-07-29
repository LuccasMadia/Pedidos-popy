import { BagIcon, ClipboardIcon } from "@/components/icons";

export type Tab = "novo" | "pedidos";

interface TabBarProps {
  active: Tab;
  onChange: (tab: Tab) => void;
  pedidosCount: number;
}

export function TabBar({ active, onChange, pedidosCount }: TabBarProps) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md border-t border-brand-dark/10 bg-white/95 backdrop-blur">
      <button
        type="button"
        onClick={() => onChange("novo")}
        className={`flex flex-1 flex-col items-center gap-1 py-3 text-xs font-semibold transition-colors ${
          active === "novo" ? "text-brand-primary" : "text-brand-ink/50"
        }`}
      >
        <BagIcon className="h-5 w-5" />
        Novo pedido
      </button>
      <button
        type="button"
        onClick={() => onChange("pedidos")}
        className={`relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-semibold transition-colors ${
          active === "pedidos" ? "text-brand-primary" : "text-brand-ink/50"
        }`}
      >
        <ClipboardIcon className="h-5 w-5" />
        Pedidos
        {pedidosCount > 0 && (
          <span className="absolute right-7 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-secondary text-[10px] font-semibold text-white">
            {pedidosCount}
          </span>
        )}
      </button>
    </nav>
  );
}
