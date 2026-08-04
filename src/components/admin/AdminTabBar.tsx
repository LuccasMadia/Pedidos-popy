export type AdminTab = "vendas" | "pedidos" | "cadastros";

const tabs: { id: AdminTab; label: string }[] = [
  { id: "vendas", label: "Vendas" },
  { id: "pedidos", label: "Pedidos" },
  { id: "cadastros", label: "Cadastros" },
];

interface AdminTabBarProps {
  active: AdminTab;
  onChange: (tab: AdminTab) => void;
}

export function AdminTabBar({ active, onChange }: AdminTabBarProps) {
  return (
    <nav className="flex gap-1 rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            active === tab.id ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
