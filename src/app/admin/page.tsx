"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

interface PendingUser {
  id: string;
  name: string;
  email: string;
  companyName: string;
  documentType: "cpf" | "cnpj";
  documentNumber: string;
  phone: string;
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}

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
      <p className="font-display text-2xl text-brand-dark">Popy Admin</p>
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
      <p className="font-display text-2xl text-brand-dark">Acesso negado</p>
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

function PendingUserCard({
  user,
  onApprove,
  onReject,
}: {
  user: PendingUser;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
      <p className="font-display text-base text-brand-dark">{user.companyName}</p>
      <p className="text-xs text-brand-ink/70">
        {user.name} · {user.email}
      </p>
      <p className="mt-2 text-xs text-brand-ink/70">
        {user.documentType.toUpperCase()}: {user.documentNumber} · Tel: {user.phone}
      </p>
      <p className="text-xs text-brand-ink/70">
        {user.street}, {user.number} · {user.neighborhood} · {user.city}/{user.state} · CEP {user.zipCode}
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onApprove(user.id)}
          className="flex-1 rounded-full bg-brand-primary py-2 text-sm font-semibold text-white active:scale-95"
        >
          Aprovar
        </button>
        <button
          type="button"
          onClick={() => onReject(user.id)}
          className="flex-1 rounded-full bg-brand-cream py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
        >
          Rejeitar
        </button>
      </div>
    </li>
  );
}

function AdminDashboard() {
  const [users, setUsers] = useState<PendingUser[] | null>(null);

  useEffect(() => {
    fetch("/api/admin/pending-users")
      .then((response) => response.json())
      .then((data) => setUsers(data.users));
  }, []);

  const handleApprove = async (id: string) => {
    await fetch(`/api/admin/users/${id}/approve`, { method: "POST" });
    setUsers((current) => (current ? current.filter((user) => user.id !== id) : current));
  };

  const handleReject = async (id: string) => {
    await fetch(`/api/admin/users/${id}/reject`, { method: "POST" });
    setUsers((current) => (current ? current.filter((user) => user.id !== id) : current));
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-4 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <p className="font-display text-2xl text-brand-dark">Cadastros pendentes</p>
        <button
          type="button"
          onClick={() => authClient.signOut()}
          className="text-sm font-semibold text-brand-ink/70"
        >
          Sair
        </button>
      </div>

      {users === null && <p className="mt-6 text-sm text-brand-ink/70">Carregando...</p>}
      {users !== null && users.length === 0 && (
        <p className="mt-6 text-sm text-brand-ink/70">Nenhum cadastro pendente.</p>
      )}

      <ul className="mt-4 space-y-3">
        {users?.map((user) => (
          <PendingUserCard key={user.id} user={user} onApprove={handleApprove} onReject={handleReject} />
        ))}
      </ul>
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
