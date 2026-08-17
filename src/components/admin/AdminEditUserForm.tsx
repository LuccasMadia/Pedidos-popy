"use client";

import { useState } from "react";

interface EditableUser {
  id: string;
  name: string;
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

interface AdminEditUserFormProps {
  user: EditableUser;
  onClose: () => void;
  onSaved: (user: EditableUser) => void;
}

export function AdminEditUserForm({ user, onClose, onSaved }: AdminEditUserFormProps) {
  const [name, setName] = useState(user.name);
  const [companyName, setCompanyName] = useState(user.companyName);
  const [documentType, setDocumentType] = useState<"cpf" | "cnpj">(user.documentType);
  const [documentNumber, setDocumentNumber] = useState(user.documentNumber);
  const [phone, setPhone] = useState(user.phone);
  const [zipCode, setZipCode] = useState(user.zipCode);
  const [street, setStreet] = useState(user.street);
  const [number, setNumber] = useState(user.number);
  const [neighborhood, setNeighborhood] = useState(user.neighborhood);
  const [city, setCity] = useState(user.city);
  const [state, setState] = useState(user.state);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-brand-cream px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary";
  const labelClass = "text-xs font-semibold text-brand-ink";

  const canSubmit =
    name.trim() !== "" &&
    companyName.trim() !== "" &&
    documentNumber.trim() !== "" &&
    phone.trim() !== "" &&
    zipCode.trim() !== "" &&
    street.trim() !== "" &&
    number.trim() !== "" &&
    neighborhood.trim() !== "" &&
    city.trim() !== "" &&
    state.trim() !== "";

  const submit = async () => {
    setError(null);

    const digits = documentNumber.replace(/\D/g, "");
    const expectedLength = documentType === "cpf" ? 11 : 14;
    if (digits.length !== expectedLength) {
      setError(documentType === "cpf" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          companyName: companyName.trim(),
          documentType,
          documentNumber: digits,
          phone: phone.trim(),
          zipCode: zipCode.trim(),
          street: street.trim(),
          number: number.trim(),
          neighborhood: neighborhood.trim(),
          city: city.trim(),
          state: state.trim(),
        }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.message ?? "Não foi possível salvar.");
        return;
      }
      const { user: updated } = await response.json();
      onSaved(updated);
    } catch {
      setError("Não foi possível salvar. Verifique sua conexão.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Editar cadastro</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className={labelClass} htmlFor="edit-user-name">
              Nome (pessoa de contato)
            </label>
            <input id="edit-user-name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-company">
              Nome da empresa
            </label>
            <input
              id="edit-user-company"
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
            <button
              type="button"
              onClick={() => setDocumentType("cnpj")}
              className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
                documentType === "cnpj" ? "bg-brand-primary text-white" : "text-brand-ink/70"
              }`}
            >
              CNPJ
            </button>
            <button
              type="button"
              onClick={() => setDocumentType("cpf")}
              className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
                documentType === "cpf" ? "bg-brand-primary text-white" : "text-brand-ink/70"
              }`}
            >
              CPF
            </button>
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-document">
              Número do {documentType === "cpf" ? "CPF" : "CNPJ"}
            </label>
            <input
              id="edit-user-document"
              value={documentNumber}
              onChange={(event) => setDocumentNumber(event.target.value)}
              placeholder="Somente números"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-phone">
              Telefone
            </label>
            <input id="edit-user-phone" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} />
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-zip">
              CEP
            </label>
            <input id="edit-user-zip" value={zipCode} onChange={(event) => setZipCode(event.target.value)} className={inputClass} />
          </div>

          <div className="flex gap-3">
            <div className="flex-[3]">
              <label className={labelClass} htmlFor="edit-user-street">
                Rua
              </label>
              <input id="edit-user-street" value={street} onChange={(event) => setStreet(event.target.value)} className={inputClass} />
            </div>
            <div className="flex-1">
              <label className={labelClass} htmlFor="edit-user-number">
                Número
              </label>
              <input id="edit-user-number" value={number} onChange={(event) => setNumber(event.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-user-neighborhood">
              Bairro
            </label>
            <input
              id="edit-user-neighborhood"
              value={neighborhood}
              onChange={(event) => setNeighborhood(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-[3]">
              <label className={labelClass} htmlFor="edit-user-city">
                Cidade
              </label>
              <input id="edit-user-city" value={city} onChange={(event) => setCity(event.target.value)} className={inputClass} />
            </div>
            <div className="flex-1">
              <label className={labelClass} htmlFor="edit-user-state">
                UF
              </label>
              <input
                id="edit-user-state"
                value={state}
                onChange={(event) => setState(event.target.value.toUpperCase())}
                maxLength={2}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          type="button"
          disabled={!canSubmit || submitting}
          onClick={submit}
          className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {submitting ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  );
}
