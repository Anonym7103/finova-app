import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACCOUNT_TYPES } from "@/lib/accounts";
import { formatCents } from "@/lib/money";
import {
  NetWorthCharts,
  type AllocationSlice,
  type NetWorthHistoryPoint,
} from "@/components/net-worth/NetWorthCharts";
import { Wallet, ShieldCheck, AlertTriangle, ArrowUpRight } from "lucide-react";

export default async function NetWorthPage() {
  const user = await requireUser();

  const accounts = await db.financialAccount.findMany({
    where: { userId: user.id, isArchived: false, includeInNetWorth: true },
    include: {
      balanceSnapshots: {
        orderBy: { snapshotDate: "asc" },
      },
    },
    orderBy: { balanceCents: "desc" },
  });

  const assetAccounts = accounts.filter((a) => a.type !== "LIABILITY");
  const liabilityAccounts = accounts.filter((a) => a.type === "LIABILITY");

  const grossAssetsCents = assetAccounts.reduce(
    (sum, a) => sum + a.balanceCents,
    0
  );
  const totalDebtsCents = liabilityAccounts.reduce(
    (sum, a) => sum + a.balanceCents,
    0
  );
  const netWorthCents = grossAssetsCents - totalDebtsCents;

  // Données de répartition (uniquement actifs positifs)
  const allocation: AllocationSlice[] = assetAccounts
    .filter((a) => a.balanceCents > 0)
    .map((a) => ({
      name: a.name,
      valueCents: a.balanceCents,
      color: a.color,
    }));

  // Agrégation chronologique sans double comptage
  const dateSet = new Set<string>();
  accounts.forEach((acc) => {
    acc.balanceSnapshots.forEach((snap) => {
      dateSet.add(snap.snapshotDate.toISOString().slice(0, 10));
    });
  });

  const sortedDates = Array.from(dateSet).sort();

  const history: NetWorthHistoryPoint[] = sortedDates.map((dateIso) => {
    let totalAtDate = 0;
    for (const acc of accounts) {
      // Prendre le dernier snapshot connu <= dateIso pour ce compte
      let latestBalance = 0;
      for (const snap of acc.balanceSnapshots) {
        if (snap.snapshotDate.toISOString().slice(0, 10) <= dateIso) {
          latestBalance = snap.balanceCents;
        }
      }
      totalAtDate +=
        acc.type === "LIABILITY" ? -latestBalance : latestBalance;
    }

    const d = new Date(`${dateIso}T00:00:00Z`);
    return {
      dateLabel: d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
      }),
      netWorthCents: totalAtDate,
    };
  });

  // Regroupement par type de compte pour le tableau détaillé
  const byTypeMap = new Map<
    string,
    { label: string; totalCents: number; count: number; isLiability: boolean }
  >();
  for (const acc of accounts) {
    const meta = ACCOUNT_TYPES[acc.type];
    const current = byTypeMap.get(acc.type) ?? {
      label: meta.label,
      totalCents: 0,
      count: 0,
      isLiability: meta.isLiability,
    };
    current.totalCents += acc.balanceCents;
    current.count += 1;
    byTypeMap.set(acc.type, current);
  }
  const typeSummary = Array.from(byTypeMap.values());

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Patrimoine global
          </h1>
          <p className="text-sm text-slate-400">
            Vision consolidée de vos actifs financiers, de vos dettes et de votre évolution patrimoniale.
          </p>
        </div>

        <Link
          href="/accounts"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold px-4 py-2.5 border border-slate-700 transition"
        >
          Gérer mes comptes
          <ArrowUpRight className="h-4 w-4 text-emerald-400" />
        </Link>
      </div>

      {/* Cartes Patrimoine Net / Brut / Dettes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-emerald-950/30 border border-emerald-500/30 p-6">
          <div className="flex items-center justify-between text-xs text-emerald-300 font-medium mb-2">
            <span>Patrimoine financier net</span>
            <Wallet className="h-4 w-4" />
          </div>
          <p className="text-3xl font-bold text-white tabular-nums">
            {formatCents(netWorthCents, user.currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Actifs financiers − Dettes enregistrées
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6">
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-2">
            <span>Patrimoine financier brut (Actifs)</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-emerald-400 tabular-nums">
            {formatCents(grossAssetsCents, user.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {assetAccounts.length} compte(s) d&apos;actifs inclus
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6">
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-2">
            <span>Passifs & Dettes</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="text-3xl font-bold text-rose-400 tabular-nums">
            {totalDebtsCents > 0
              ? `-${formatCents(totalDebtsCents, user.currency)}`
              : formatCents(0, user.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {liabilityAccounts.length} dette(s) suivie(s)
          </p>
        </div>
      </div>

      {/* Graphiques interactifs */}
      <NetWorthCharts
        allocation={allocation}
        history={history}
        currency={user.currency}
      />

      {/* Récapitulatif par classe d'actif */}
      <section className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">
            Détail par catégorie de compte
          </h2>
        </div>

        {typeSummary.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Aucun compte inclus dans le patrimoine. Ajoutez vos comptes depuis la rubrique « Comptes bancaires ».
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {typeSummary.map((row) => (
              <div
                key={row.label}
                className="px-6 py-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-white">{row.label}</p>
                  <p className="text-xs text-slate-500">
                    {row.count} compte(s)
                  </p>
                </div>
                <p
                  className={`text-sm font-bold tabular-nums ${
                    row.isLiability ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {row.isLiability ? "-" : ""}
                  {formatCents(row.totalCents, user.currency)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}