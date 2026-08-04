"use client";

import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { flavorById, statusMeta, type FlavorId, type OrderStatus } from "@/lib/data";

interface SalesSummary {
  totalRevenue: number;
  orderCount: number;
  avgTicket: number;
  revenueByDay: { date: string; revenue: number }[];
  topFlavors: { flavorId: FlavorId; qty: number }[];
  statusBreakdown: { status: OrderStatus; count: number }[];
}

const periods = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
];

function formatCurrency(value: number): string {
  return `R$ ${value.toFixed(2).replace(".", ",")}`;
}

function formatChartDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

export function SalesDashboard() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/sales-summary?days=${days}`)
      .then((response) => response.json())
      .then((data) => setSummary(data.summary))
      .catch(() => setError("Não foi possível carregar o resumo de vendas."));
  }, [days]);

  const selectPeriod = (next: number) => {
    setSummary(null);
    setError(null);
    setDays(next);
  };

  return (
    <div>
      <div className="flex gap-2">
        {periods.map((period) => (
          <button
            key={period.days}
            type="button"
            onClick={() => selectPeriod(period.days)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10 ${
              days === period.days ? "bg-brand-primary text-white" : "bg-white text-brand-ink/70"
            }`}
          >
            {period.label}
          </button>
        ))}
      </div>

      {summary === null ? (
        <p className="mt-4 text-sm text-brand-ink/70">{error ?? "Carregando..."}</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Faturamento</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{formatCurrency(summary.totalRevenue)}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Pedidos</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{summary.orderCount}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
              <p className="text-xs text-brand-ink/70">Ticket médio</p>
              <p className="mt-1 font-display text-xl text-brand-dark">{formatCurrency(summary.avgTicket)}</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <p className="text-sm font-semibold text-brand-dark">Faturamento por dia</p>
            <div className="mt-2 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.revenueByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--brand-dark)" strokeOpacity={0.06} />
                  <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={40} />
                  <Tooltip
                    labelFormatter={(label) => formatChartDate(label as string)}
                    formatter={(value) => formatCurrency(value as number)}
                  />
                  <Line type="monotone" dataKey="revenue" stroke="var(--brand-primary)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {summary.statusBreakdown.map((entry) => (
              <span
                key={entry.status}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: statusMeta[entry.status].color }}
              >
                {statusMeta[entry.status].label}: {entry.count}
              </span>
            ))}
          </div>

          <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-brand-dark/10">
            <p className="text-sm font-semibold text-brand-dark">Sabores mais vendidos</p>
            <ul className="mt-3 space-y-2">
              {summary.topFlavors.length === 0 && (
                <li className="text-sm text-brand-ink/70">Sem pedidos no período.</li>
              )}
              {summary.topFlavors.map((flavor) => {
                const maxQty = summary.topFlavors[0]?.qty || 1;
                return (
                  <li key={flavor.flavorId}>
                    <div className="flex justify-between text-sm text-brand-ink">
                      <span>{flavorById[flavor.flavorId].name}</span>
                      <span className="font-semibold text-brand-dark">{flavor.qty}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-brand-cream">
                      <div
                        className="h-2 rounded-full bg-brand-primary"
                        style={{ width: `${(flavor.qty / maxQty) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
