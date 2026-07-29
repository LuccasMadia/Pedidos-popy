import { BagIcon } from "@/components/icons";

interface CartBarProps {
  count: number;
  total: number;
  onOpen: () => void;
}

export function CartBar({ count, total, onOpen }: CartBarProps) {
  if (count === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-20 z-30 mx-auto max-w-md px-4">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center justify-between rounded-full bg-brand-dark px-5 py-3.5 text-white shadow-lg transition-transform active:scale-[0.98]"
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <BagIcon className="h-5 w-5" />
          {count} {count === 1 ? "item" : "itens"}
        </span>
        <span className="font-display text-sm">
          R$ {total.toFixed(2).replace(".", ",")} · Ver sacola
        </span>
      </button>
    </div>
  );
}
