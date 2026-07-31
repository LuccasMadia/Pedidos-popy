"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

type Mode = "signin" | "signup";

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit =
    email.trim() !== "" && password.trim() !== "" && (mode === "signin" || name.trim() !== "");

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);

    const result =
      mode === "signin"
        ? await authClient.signIn.email({ email: email.trim(), password })
        : await authClient.signUp.email({ email: email.trim(), password, name: name.trim() });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Algo deu errado. Tente novamente.");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-brand-dark">Popy</p>
      <p className="mt-1 text-sm text-brand-ink/70">
        {mode === "signin" ? "Entre para fazer seu pedido" : "Crie sua conta para pedir"}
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
            <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-name">
              Nome
            </label>
            <input
              id="auth-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome"
              className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-email">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="seu@email.com"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-brand-ink" htmlFor="auth-password">
            Senha
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-xl border border-brand-dark/10 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-primary"
          />
        </div>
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
