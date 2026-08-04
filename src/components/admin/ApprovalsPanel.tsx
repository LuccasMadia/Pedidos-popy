"use client";

import { useEffect, useState } from "react";

type ApprovalStatus = "pending" | "approved" | "rejected";

interface AdminUser {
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
  approvalStatus: ApprovalStatus;
}

const statusBadgeMeta: Record<ApprovalStatus, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "bg-amber-100 text-amber-700" },
  approved: { label: "Aprovado", className: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "Rejeitado", className: "bg-red-100 text-red-700" },
};

function UserCard({
  user,
  onApprove,
  onReject,
}: {
  user: AdminUser;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const badge = statusBadgeMeta[user.approvalStatus];

  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-brand-dark">{user.companyName}</p>
          <p className="text-xs text-brand-ink/70">
            {user.name} · {user.email}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      </div>
      <p className="mt-2 text-xs text-brand-ink/70">
        {user.documentType.toUpperCase()}: {user.documentNumber} · Tel: {user.phone}
      </p>
      <p className="text-xs text-brand-ink/70">
        {user.street}, {user.number} · {user.neighborhood} · {user.city}/{user.state} · CEP {user.zipCode}
      </p>
      <div className="mt-3 flex gap-2">
        {user.approvalStatus !== "approved" && (
          <button
            type="button"
            onClick={() => onApprove(user.id)}
            className="flex-1 rounded-full bg-brand-primary py-2 text-sm font-semibold text-white active:scale-95"
          >
            Aprovar
          </button>
        )}
        {user.approvalStatus !== "rejected" && (
          <button
            type="button"
            onClick={() => onReject(user.id)}
            className="flex-1 rounded-full bg-brand-cream py-2 text-sm font-semibold text-brand-ink ring-1 ring-brand-dark/10 active:scale-95"
          >
            Rejeitar
          </button>
        )}
      </div>
    </li>
  );
}

export function ApprovalsPanel() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) => response.json())
      .then((data) => setUsers(data.users))
      .catch(() => setError("Não foi possível carregar os cadastros."));
  }, []);

  const updateStatus = async (id: string, status: ApprovalStatus) => {
    await fetch(`/api/admin/users/${id}/${status === "approved" ? "approve" : "reject"}`, { method: "POST" });
    setUsers((current) =>
      current ? current.map((user) => (user.id === id ? { ...user, approvalStatus: status } : user)) : current,
    );
  };

  if (users === null) return <p className="text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>;
  if (users.length === 0) return <p className="text-sm text-brand-ink/70">Nenhum cadastro ainda.</p>;

  return (
    <ul className="space-y-3">
      {users.map((user) => (
        <UserCard
          key={user.id}
          user={user}
          onApprove={(id) => updateStatus(id, "approved")}
          onReject={(id) => updateStatus(id, "rejected")}
        />
      ))}
    </ul>
  );
}
