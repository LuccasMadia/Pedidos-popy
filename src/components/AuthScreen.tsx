"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Logo } from "@/components/Logo";

type Mode = "signin" | "signup";
type DocumentType = "cpf" | "cnpj";

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [documentType, setDocumentType] = useState<DocumentType>("cnpj");
  const [documentNumber, setDocumentNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit =
    email.trim() !== "" &&
    password.trim() !== "" &&
    (mode === "signin" ||
      (name.trim() !== "" &&
        confirmPassword.trim() !== "" &&
        companyName.trim() !== "" &&
        documentNumber.trim() !== "" &&
        phone.trim() !== "" &&
        zipCode.trim() !== "" &&
        street.trim() !== "" &&
        number.trim() !== "" &&
        neighborhood.trim() !== "" &&
        city.trim() !== "" &&
        state.trim() !== ""));

  const handleSubmit = async () => {
    setError(null);

    if (mode === "signup") {
      if (password !== confirmPassword) {
        setError("As senhas não coincidem.");
        return;
      }

      const digits = documentNumber.replace(/\D/g, "");
      const expectedLength = documentType === "cpf" ? 11 : 14;
      if (digits.length !== expectedLength) {
        setError(documentType === "cpf" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos.");
        return;
      }
    }

    setLoading(true);

    const result =
      mode === "signin"
        ? await authClient.signIn.email({ email: email.trim(), password })
        : await authClient.signUp.email({
            email: email.trim(),
            password,
            name: name.trim(),
            companyName: companyName.trim(),
            documentType,
            documentNumber: documentNumber.replace(/\D/g, ""),
            phone: phone.trim(),
            zipCode: zipCode.trim(),
            street: street.trim(),
            number: number.trim(),
            neighborhood: neighborhood.trim(),
            city: city.trim(),
            state: state.trim(),
          });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary";
  const labelClass = "text-xs font-semibold text-brand-ink";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
      <Logo className="h-9 w-auto" />
      <p className="mt-1 text-sm text-brand-ink/70">
        {mode === "signin" ? "Entre para fazer seu pedido" : "Crie sua conta para pedir no atacado"}
      </p>

      <div className="mt-6 flex rounded-full bg-brand-cream p-1 ring-1 ring-brand-dark/10">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            mode === "signin" ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            mode === "signup" ? "bg-brand-primary text-white" : "text-brand-ink/70"
          }`}
        >
          Criar conta
        </button>
      </div>

      <div className="mt-6 space-y-3">
        {mode === "signup" && (
          <div>
            <label className={labelClass} htmlFor="auth-name">
              Nome (pessoa de contato)
            </label>
            <input
              id="auth-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome"
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label className={labelClass} htmlFor="auth-email">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="seu@email.com"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="auth-password">
            Senha
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className={inputClass}
          />
        </div>

        {mode === "signup" && (
          <>
            <div>
              <label className={labelClass} htmlFor="auth-confirm-password">
                Confirmar senha
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/50">Dados da empresa</p>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-company-name">
                Nome da empresa
              </label>
              <input
                id="auth-company-name"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                placeholder="Razão social ou nome fantasia"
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
              <label className={labelClass} htmlFor="auth-document-number">
                Número do {documentType === "cpf" ? "CPF" : "CNPJ"}
              </label>
              <input
                id="auth-document-number"
                value={documentNumber}
                onChange={(event) => setDocumentNumber(event.target.value)}
                placeholder="Somente números"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-phone">
                Telefone
              </label>
              <input
                id="auth-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="(00) 00000-0000"
                className={inputClass}
              />
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/50">Endereço</p>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-zip-code">
                CEP
              </label>
              <input
                id="auth-zip-code"
                value={zipCode}
                onChange={(event) => setZipCode(event.target.value)}
                placeholder="00000-000"
                className={inputClass}
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-[3]">
                <label className={labelClass} htmlFor="auth-street">
                  Rua
                </label>
                <input
                  id="auth-street"
                  value={street}
                  onChange={(event) => setStreet(event.target.value)}
                  placeholder="Nome da rua"
                  className={inputClass}
                />
              </div>
              <div className="flex-1">
                <label className={labelClass} htmlFor="auth-number">
                  Número
                </label>
                <input
                  id="auth-number"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="123"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="auth-neighborhood">
                Bairro
              </label>
              <input
                id="auth-neighborhood"
                value={neighborhood}
                onChange={(event) => setNeighborhood(event.target.value)}
                placeholder="Bairro"
                className={inputClass}
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-[3]">
                <label className={labelClass} htmlFor="auth-city">
                  Cidade
                </label>
                <input
                  id="auth-city"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="Cidade"
                  className={inputClass}
                />
              </div>
              <div className="flex-1">
                <label className={labelClass} htmlFor="auth-state">
                  UF
                </label>
                <input
                  id="auth-state"
                  value={state}
                  onChange={(event) => setState(event.target.value.toUpperCase())}
                  placeholder="SP"
                  maxLength={2}
                  className={inputClass}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <button
        type="button"
        disabled={!canSubmit || loading}
        onClick={handleSubmit}
        className="mt-5 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
      >
        {loading ? (mode === "signin" ? "Entrando..." : "Criando conta...") : mode === "signin" ? "Entrar" : "Criar conta"}
      </button>
    </div>
  );
}
