"use client";

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { formatCents } from "@/lib/money";

export interface AllocationSlice {
  name: string;
  valueCents: number;
  color: string;
}

export interface NetWorthHistoryPoint {
  dateLabel: string;
  netWorthCents: number;
}

interface NetWorthChartsProps {
  allocation: AllocationSlice[];
  history: NetWorthHistoryPoint[];
  currency: string;
}

export function NetWorthCharts({
  allocation,
  history,
  currency,
}: NetWorthChartsProps) {
  const totalAssetsCents = allocation.reduce((s, a) => s + a.valueCents, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Graphique 1 : Répartition du patrimoine financier */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6">
        <h2 className="text-base font-semibold text-white mb-1">
          Répartition des actifs financiers
        </h2>
        <p className="text-xs text-slate-400 mb-6">
          Distribution par compte (hors dettes et sans double comptage)
        </p>

        {allocation.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-slate-500">
            Ajoutez au moins un compte avec un solde positif pour afficher la répartition.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocation}
                    dataKey="valueCents"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {allocation.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      border: "1px solid #1e293b",
                      borderRadius: "0.75rem",
                      color: "#f8fafc",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown) => [
                      formatCents(Number(value ?? 0), currency),
                      "Montant",
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {allocation.map((slice) => {
                const pct =
                  totalAssetsCents > 0
                    ? ((slice.valueCents / totalAssetsCents) * 100).toFixed(1)
                    : "0.0";
                return (
                  <div
                    key={slice.name}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="text-slate-300 truncate">{slice.name}</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="font-semibold text-white">
                        {formatCents(slice.valueCents, currency)}
                      </span>
                      <span className="text-slate-500 ml-1.5">({pct} %)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Graphique 2 : Évolution historique du patrimoine net */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6">
        <h2 className="text-base font-semibold text-white mb-1">
          Évolution du patrimoine net
        </h2>
        <p className="text-xs text-slate-400 mb-6">
          Historique consolidé de l&apos;ensemble de vos comptes actifs moins vos dettes
        </p>

        {history.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-slate-500">
            L&apos;historique se construira automatiquement au fil de vos opérations.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={history}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1e293b"
                  vertical={false}
                />
                <XAxis
                  dataKey="dateLabel"
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val: number) => `${Math.round(val / 100)} €`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "1px solid #1e293b",
                    borderRadius: "0.75rem",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                  formatter={(value: unknown) => [
                    formatCents(Number(value ?? 0), currency),
                    "Patrimoine net",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="netWorthCents"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#netWorthGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}