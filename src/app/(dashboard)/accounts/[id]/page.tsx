import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACCOUNT_TYPES } from "@/lib/accounts";
import { formatBpsRate, formatCents } from "@/lib/money";
import { AccountEvolutionChart } from "@/components/accounts/AccountEvolutionChart";
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Wallet,
  ArrowLeftRight,
} from "lucide-react";

interface AccountDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AccountDetailPage({
  params,
}: AccountDetailPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const account = await db.financialAccount.findFirst({
    where: { id, userId: user.id },
    include: {
      bankConnection: true,
      transactions: {
        include: { category: true },
        orderBy: { date: "desc" },
        take: 50,
      },
      balanceSnapshots: {
        orderBy: { snapshotDate: "asc" },
        take: 60,
      },
    },
  });

  if (!account) {
    notFound();
  }

  const meta = ACCOUNT_TYPES[account.type];

  const totalIncomeCents = account.transactions
    .filter((t) => t.status === "SETTLED" && t.type === "INCOME")
    .reduce((sum, t) => sum + t.amountCents, 0);

  const totalExpenseCents = account.transactions
    .filter((t) => t.status === "SETTLED" && t.type === "EXPENSE")
    .reduce((sum, t) => sum + t.amountCents, 0);

  const chartData = account.balanceSnapshots.map((snap) => ({
    dateLabel: snap.snapshotDate.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
    }),
    balanceCents: snap.balanceCents,
  }));

  return (
    <div className="space-y-8">
      {/* Navigation retour */}
      <div>
        <Link
          href="/accounts"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white mb-4 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à tous mes comptes
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="h-4 w-4 rounded-full shrink-0"
              style={{ backgroundColor: account.color }}
            />
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                {account.name}
              </h1>
              <p className="text-sm text-slate-400">
                {meta.label}
                {account.interestRateBps != null
                  ? ` • Rémunération : ${formatBpsRate(account.interestRateBps)}`
                  : ""}
                {account.bankConnection
                  ? ` • Connecté via ${account.bankConnection.institutionName}`
                  : " • Suivi manuel"}
              </p>
            </div>
          </div>

          <Link
            href="/transactions"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold px-4 py-2.5 transition"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Ajouter une opération
          </Link>
        </div>
      </div>

      {/* KPI du compte */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>{meta.isLiability ? "Capital restant dû" : "Solde actuel"}</span>
            <Wallet className="h-4 w-4 text-emerald-400" />
          </div>
          <p
            className={`text-2xl font-bold tabular-nums ${
              meta.isLiability ? "text-rose-400" : "text-white"
            }`}
          >
            {meta.isLiability ? "-" : ""}
            {formatCents(account.balanceCents, account.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Solde initial : {formatCents(account.initialBalanceCents, account.currency)}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Total des revenus enregistrés</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">
            +{formatCents(totalIncomeCents, account.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sur les 50 dernières opérations</p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Total des dépenses enregistrées</span>
            <TrendingDown className="h-4 w-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 tabular-nums">
            -{formatCents(totalExpenseCents, account.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Hors transferts internes</p>
        </div>
      </div>

      {/* Graphique d'évolution du solde */}
      <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-white">
            Évolution du solde dans le temps
          </h2>
          <p className="text-xs text-slate-400">
            Mis à jour automatiquement à chaque modification ou transaction encaissée.
          </p>
        </div>
        <AccountEvolutionChart
          data={chartData}
          color={account.color}
          currency={account.currency}
        />
      </section>

      {/* Historique des transactions du compte */}
      <section className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            Historique des transactions
          </h2>
          <span className="text-xs text-slate-400">
            {account.transactions.length} opération(s)
          </span>
        </div>

        {account.transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Aucune transaction enregistrée sur ce compte pour le moment. Nous allons activer la saisie des revenus, dépenses et virements à l&apos;Étape 4.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {account.transactions.map((tx) => {
              const isCredit =
                tx.type === "INCOME" ||
                (tx.type === "INTERNAL_TRANSFER" && tx.isTransferOut === false);
              return (
                <div
                  key={tx.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-800/30 transition"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {tx.description ||
                        tx.category?.name ||
                        (tx.type === "INTERNAL_TRANSFER"
                          ? "Virement interne"
                          : "Opération")}
                    </p>
                    <p className="text-xs text-slate-400">
                      {tx.date.toLocaleDateString("fr-FR")}
                      {tx.category ? ` • ${tx.category.name}` : ""}
                    </p>
                  </div>
                  <p
                    className={`text-sm font-semibold tabular-nums ${
                      tx.type === "INTERNAL_TRANSFER"
                        ? "text-sky-400"
                        : isCredit
                          ? "text-emerald-400"
                          : "text-rose-400"
                    }`}
                  >
                    {isCredit ? "+" : "-"}
                    {formatCents(tx.amountCents, account.currency)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}