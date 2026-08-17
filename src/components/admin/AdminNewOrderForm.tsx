"use client";

import { useEffect, useState } from "react";
import { flavors, orderTotal, type DeliveryAddress, type FlavorId } from "@/lib/data";
import { cartEntries, cartKey, type Cart } from "@/lib/cart";
import { FlavorRow } from "@/components/FlavorRow";

interface Company {
  id: string;
  companyName: string;
  approvalStatus: "pending" | "approved" | "rejected";
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}

const emptyAddress: DeliveryAddress = {
  zipCode: "",
  street: "",
  number: "",
  neighborhood: "",
  city: "",
  state: "",
};

interface AdminNewOrderFormProps {
  onClose: () => void;
  onCreated: () => void;
}

export function AdminNewOrderForm({ onClose, onCreated }: AdminNewOrderFormProps) {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [endCustomerName, setEndCustomerName] = useState("");
  const [address, setAddress] = useState<DeliveryAddress>(emptyAddress);
  const [cart, setCart] = useState<Cart>({});
  const [expandedFlavorId, setExpandedFlavorId] = useState<FlavorId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) => response.json())
      .then((data) => setCompanies((data.users as Company[]).filter((user) => user.approvalStatus === "approved")))
      .catch(() => setError("Não foi possível carregar as empresas."));
  }, []);

  const selectCompany = (id: string) => {
    setCompanyId(id);
    const company = companies?.find((candidate) => candidate.id === id);
    if (company) {
      setAddress({
        zipCode: company.zipCode,
        street: company.street,
        number: company.number,
        neighborhood: company.neighborhood,
        city: company.city,
        state: company.state,
      });
    }
  };

  const entries = cartEntries(cart);
  const total = orderTotal(entries);
  const canSubmit =
    companyId !== "" &&
    endCustomerName.trim() !== "" &&
    entries.length > 0 &&
    Object.values(address).every((value) => value.trim() !== "");

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: companyId,
          endCustomerName: endCustomerName.trim(),
          items: entries.map(({ flavorId, sizeId, qty }) => ({ flavorId, sizeId, qty })),
          delivery: address,
        }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível criar o pedido.");
        return;
      }
      onCreated();
    } catch {
      setError("Não foi possível criar o pedido. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Novo pedido</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        <div className="mt-4">
          <label className="text-xs font-semibold text-brand-ink" htmlFor="new-order-company">
            Empresa
          </label>
          <select
            id="new-order-company"
            value={companyId}
            onChange={(event) => selectCompany(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          >
            <option value="">{companies === null ? "Carregando..." : "Selecione"}</option>
            {companies?.map((company) => (
              <option key={company.id} value={company.id}>
                {company.companyName}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3">
          <label className="text-xs font-semibold text-brand-ink" htmlFor="new-order-end-customer">
            Nome do cliente
          </label>
          <input
            id="new-order-end-customer"
            value={endCustomerName}
            onChange={(event) => setEndCustomerName(event.target.value)}
            placeholder="Quem está pedindo?"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>

        <div className="mt-4 border-t border-brand-dark/10 pt-4">
          <p className="text-xs font-semibold text-brand-ink">Endereço de entrega</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <input
              value={address.zipCode}
              onChange={(event) => setAddress((current) => ({ ...current, zipCode: event.target.value }))}
              placeholder="CEP"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.number}
              onChange={(event) => setAddress((current) => ({ ...current, number: event.target.value }))}
              placeholder="Número"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.street}
              onChange={(event) => setAddress((current) => ({ ...current, street: event.target.value }))}
              placeholder="Rua"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.neighborhood}
              onChange={(event) => setAddress((current) => ({ ...current, neighborhood: event.target.value }))}
              placeholder="Bairro"
              className="col-span-2 rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.city}
              onChange={(event) => setAddress((current) => ({ ...current, city: event.target.value }))}
              placeholder="Cidade"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <input
              value={address.state}
              onChange={(event) => setAddress((current) => ({ ...current, state: event.target.value }))}
              placeholder="UF"
              className="rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
          </div>
        </div>

        <div className="mt-4 border-t border-brand-dark/10 pt-4">
          <p className="text-xs font-semibold text-brand-ink">Itens</p>
          <div className="mt-2 flex flex-col gap-2">
            {flavors.map((flavor) => (
              <FlavorRow
                key={flavor.id}
                flavor={flavor}
                cart={cart}
                expanded={expandedFlavorId === flavor.id}
                onToggle={() => setExpandedFlavorId((current) => (current === flavor.id ? null : flavor.id))}
                onIncrement={(sizeId) => {
                  const key = cartKey(flavor.id, sizeId);
                  setCart((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
                }}
                onDecrement={(sizeId) => {
                  const key = cartKey(flavor.id, sizeId);
                  setCart((current) => {
                    const qty = (current[key] ?? 0) - 1;
                    const next = { ...current };
                    if (qty <= 0) delete next[key];
                    else next[key] = qty;
                    return next;
                  });
                }}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-brand-ink">Total</span>
          <span className="font-display text-lg text-brand-dark">R$ {total.toFixed(2).replace(".", ",")}</span>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={!canSubmit || submitting}
          onClick={submit}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Criando..." : "Criar pedido"}
        </button>
      </div>
    </div>
  );
}
