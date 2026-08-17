"use client";

import { useEffect, useState } from "react";
import { AdminEditUserForm } from "@/components/admin/AdminEditUserForm";

type ApprovalStatus = "pending" | "approved" | "rejected";
type SubTab = "solicitacoes" | "cadastros";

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
  approved: { label: "Ativo", className: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "Rejeitado", className: "bg-red-100 text-red-700" },
};

const subTabs: { id: SubTab; label: string }[] = [
  { id: "solicitacoes", label: "Solicitações" },
  { id: "cadastros", label: "Cadastros" },
];

function UserCard({
  user,
  isActiveTab,
  onApprove,
  onReject,
  onEdit,
}: {
  user: AdminUser;
  isActiveTab: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onEdit: (user: AdminUser) => void;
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
        {isActiveTab && (
          <button
            type="button"
            onClick={() => onEdit(user)}
            className="flex-1 rounded-full bg-brand-dark py-2 text-sm font-semibold text-white active:scale-95"
          >
            Editar
          </button>
        )}
        {!isActiveTab && user.approvalStatus !== "approved" && (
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
            {isActiveTab ? "Desativar" : "Rejeitar"}
          </button>
        )}
      </div>
    </li>
  );
}

export function ApprovalsPanel() {
  const [subTab, setSubTab] = useState<SubTab>("solicitacoes");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);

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

  const visibleUsers = (users ?? []).filter((user) =>
    subTab === "cadastros" ? user.approvalStatus === "approved" : user.approvalStatus !== "approved",
  );

  return (
    <div>
      <div className="flex gap-2">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
              subTab === tab.id ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {users === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}
      {users !== null && visibleUsers.length === 0 && (
        <p className="mt-4 text-sm text-brand-ink/70">
          {subTab === "cadastros" ? "Nenhum cadastro ativo ainda." : "Nenhuma solicitação por aqui."}
        </p>
      )}

      {users !== null && visibleUsers.length > 0 && (
        <ul className="mt-4 space-y-3">
          {visibleUsers.map((user) => (
            <UserCard
              key={user.id}
              user={user}
              isActiveTab={subTab === "cadastros"}
              onApprove={(id) => updateStatus(id, "approved")}
              onReject={(id) => updateStatus(id, "rejected")}
              onEdit={setEditingUser}
            />
          ))}
        </ul>
      )}

      {editingUser && (
        <AdminEditUserForm
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSaved={(updated) => {
            setUsers((current) =>
              current
                ? current.map((existing) => (existing.id === updated.id ? { ...existing, ...updated } : existing))
                : current,
            );
            setEditingUser(null);
          }}
        />
      )}
    </div>
  );
}
