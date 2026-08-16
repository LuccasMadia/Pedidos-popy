"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AdminTabBar, type AdminTab } from "@/components/admin/AdminTabBar";
import { SalesDashboard } from "@/components/admin/SalesDashboard";
import { AdminOrdersPanel } from "@/components/admin/AdminOrdersPanel";
import { ApprovalsPanel } from "@/components/admin/ApprovalsPanel";
import { Logo } from "@/components/Logo";

function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    const result = await authClient.signIn.email({ email: email.trim(), password });
    setLoading(false);
    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <div className="flex items-center gap-2">
        <Logo className="h-8 w-auto" />
        <span className="font-display text-lg text-brand-dark">Admin</span>
      </div>
      <p className="mt-1 text-sm text-brand-ink/70">Entre com sua conta de administrador</p>

      <div className="mt-6 space-y-3">
        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="admin-email">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="admin-password">
            Senha
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <button
        type="button"
        disabled={loading || email.trim() === "" || password.trim() === ""}
        onClick={handleSubmit}
        className="mt-5 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {loading ? "Entrando..." : "Entrar"}
      </button>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo className="h-10 w-auto" />
      <p className="mt-4 font-display text-2xl text-brand-dark">Acesso negado</p>
      <p className="mt-2 text-sm text-brand-ink/70">Essa conta não tem permissão de administrador.</p>
      <button
        type="button"
        onClick={() => authClient.signOut()}
        className="mt-6 rounded-full bg-brand-cream px-5 py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
      >
        Sair
      </button>
    </div>
  );
}

function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>("vendas");

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Logo className="h-8 w-auto" />
          <span className="font-display text-lg text-brand-dark">Admin</span>
        </div>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="text-sm font-semibold text-brand-ink/70"
        >
          Sair
        </button>
      </div>

      <div className="mt-4">
        <AdminTabBar active={tab} onChange={setTab} />
      </div>

      <div className="mt-6">
        {tab === "vendas" && <SalesDashboard />}
        {tab === "pedidos" && <AdminOrdersPanel />}
        {tab === "cadastros" && <ApprovalsPanel />}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-brand-ink/70">Carregando...</p>
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  if (session.user.role !== "admin") {
    return <AccessDenied />;
  }

  return <AdminDashboard />;
}
