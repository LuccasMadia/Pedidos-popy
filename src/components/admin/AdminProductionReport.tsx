"use client";

import { useEffect, useState } from "react";
import { flavorById, sizeById, type FlavorId, type OrderSource, type SizeId } from "@/lib/data";

interface ProductionReport {
  byFlavorSize: { flavorId: FlavorId; sizeId: SizeId; qty: number }[];
  totalOrders: number;
  totalUnits: number;
  bySource: { source: OrderSource; orders: number }[];
}

const sourceLabel: Record<OrderSource, string> = { site: "Site", manual: "Manual" };

interface AdminProductionReportProps {
  onClose: () => void;
  onConfirmed: () => void;
}

export function AdminProductionReport({ onClose, onConfirmed }: AdminProductionReportProps) {
  const [report, setReport] = useState<ProductionReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    fetch("/api/admin/production")
      .then((response) => response.json())
      .then((data) => setReport(data.report))
      .catch(() => setError("Não foi possível gerar o relatório."));
  }, []);

  const confirm = async () => {
    setConfirming(true);
    try {
      const response = await fetch("/api/admin/production", { method: "POST" });
      if (!response.ok) {
        setError("Não foi possível confirmar a produção.");
        return;
      }
      onConfirmed();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-brand-dark/40 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg text-brand-dark">Produção do dia</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-brand-ink/70">
            Fechar
          </button>
        </div>

        {report === null && <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>}

        {report !== null && report.totalOrders === 0 && (
          <p className="mt-4 text-sm text-brand-ink/70">Nenhum pedido pendente de produção.</p>
        )}

        {report !== null && report.totalOrders > 0 && (
          <>
            <ul className="mt-4 space-y-1.5 text-sm text-brand-ink">
              {report.byFlavorSize.map((entry) => (
                <li key={`${entry.flavorId}-${entry.sizeId}`} className="flex items-center justify-between">
                  <span>
                    {flavorById[entry.flavorId].name} · {sizeById(entry.flavorId, entry.sizeId).label}
                  </span>
                  <span className="font-semibold text-brand-dark">{entry.qty}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-brand-dark/10 pt-3 text-sm text-brand-ink">
              <p>
                {report.totalOrders} pedido(s) · {report.totalUnits} unidade(s)
              </p>
              <p className="mt-1 text-brand-ink/70">
                {report.bySource.map((entry) => `${sourceLabel[entry.source]}: ${entry.orders}`).join(" · ")}
              </p>
            </div>
          </>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        {report !== null && report.totalOrders > 0 && (
          <button
            type="button"
            disabled={confirming}
            onClick={confirm}
            className="mt-4 w-full rounded-full bg-brand-primary py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {confirming ? "Confirmando..." : "Confirmar e mover para produção"}
          </button>
        )}
      </div>
    </div>
  );
}
