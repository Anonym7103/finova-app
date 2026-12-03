"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { formatCents } from "@/lib/money";

export interface BalancePoint {
  dateLabel: string;
  balanceCents: number;
}

interface AccountEvolutionChartProps {
  data: BalancePoint[];
  color: string;
  currency: string;
}

export function AccountEvolutionChart({
  data,
  color,
  currency,
}: AccountEvolutionChartProps) {
  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500">
        Aucune donnée d&apos;évolution disponible pour ce compte.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="accountGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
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
              "Solde",
            ]}
          />
          <Area
            type="monotone"
            dataKey="balanceCents"
            stroke={color}
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#accountGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}