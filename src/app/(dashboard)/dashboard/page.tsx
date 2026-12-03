import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/money";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Repeat,
  PlusCircle,
  Landmark,
  FlaskConical,
  ArrowUpRight,
} from "lucide-react";

export default async function DashboardPage() {
  const user = await requireUser();

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59
  );

  const [accounts, monthTransactions, activeSubscriptions, categoriesCount] =
    await Promise.all([
      db.financialAccount.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: { createdAt: "asc" },
      }),
      db.transaction.findMany({
        where: {
          userId: user.id,
          status: "SETTLED",
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        include: { category: true, account: true },
        orderBy: { date: "desc" },
      }),
      db.personalSubscription.findMany({
        where: { userId: user.id, status: "ACTIVE" },
      }),
      db.category.count({ where: { userId: user.id } }),
    ]);

  // Calcul du patrimoine net (Actifs - Dettes)
  const totalNetWorthCents = accounts
    .filter((a) => a.includeInNetWorth)
    .reduce(
      (sum, acc) =>
        acc.type === "LIABILITY"
          ? sum - acc.balanceCents
          : sum + acc.balanceCents,
      0
    );

  // Revenus et dépenses du mois (les virements internes INTERNAL_TRANSFER sont exclus !)
  const monthlyIncomeCents = monthTransactions
    .filter((t) => t.type === "INCOME")
    .reduce((sum, t) => sum + t.amountCents, 0);

  const monthlyExpenseCents = monthTransactions
    .filter((t) => t.type === "EXPENSE")
    .reduce((sum, t) => sum + t.amountCents, 0);

  // Coût mensuel estimé des abonnements personnels actifs
  const monthlySubscriptionsCents = activeSubscriptions.reduce((sum, sub) => {
    if (sub.billingCycle === "MONTHLY") return sum + sub.amountCents;
    if (sub.billingCycle === "YEARLY")
      return sum + Math.round(sub.amountCents / 12);
    if (sub.billingCycle === "QUARTERLY")
      return sum + Math.round(sub.amountCents / 3);
    if (sub.billingCycle === "WEEKLY")
      return sum + Math.round((sub.amountCents * 52) / 12);
    return sum;
  }, 0);

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Bonjour, {user.name || "Bienvenue"}
          </h1>
          <p className="text-sm text-slate-400">
            Synthèse globale de votre situation financière —{" "}
            {now.toLocaleDateString("fr-FR", {
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/accounts"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold px-4 py-2.5 border border-slate-700 transition"
          >
            <Landmark className="h-4 w-4 text-emerald-400" />
            Gérer mes comptes
          </Link>
          <Link
            href="/transactions"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold px-4 py-2.5 transition"
          >
            <PlusCircle className="h-4 w-4" />
            Nouvelle opération
          </Link>
        </div>
      </div>

      {/* 4 Cartes KPI principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-2">
            <span>Patrimoine total net</span>
            <Wallet className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {formatCents(totalNetWorthCents, user.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {accounts.length} compte(s) actif(s)
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-2">
            <span>Revenus du mois</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">
            +{formatCents(monthlyIncomeCents, user.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Hors virements internes</p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-2">
            <span>Dépenses du mois</span>
            <TrendingDown className="h-4 w-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 tabular-nums">
            -{formatCents(monthlyExpenseCents, user.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Solde mensuel :{" "}
            {formatCents(
              monthlyIncomeCents - monthlyExpenseCents,
              user.currency
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-2">
            <span>Abonnements personnels</span>
            <Repeat className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {formatCents(monthlySubscriptionsCents, user.currency)}
            <span className="text-xs font-normal text-slate-400"> /mois</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {activeSubscriptions.length} abonnement(s) actif(s)
          </p>
        </div>
      </div>

      {/* État initial guidé si aucun compte bancaire n'a encore été ajouté */}
      {accounts.length === 0 ? (
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 border border-emerald-500/30 p-8">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-300 mb-3">
            Espace initialisé avec succès
          </span>
          <h2 className="text-xl font-bold text-white mb-2">
            Votre architecture financière est prête
          </h2>
          <p className="text-sm text-slate-300 max-w-2xl mb-6">
            Nous avons configuré vos{" "}
            <strong>{categoriesCount} catégories par défaut</strong> (Salaire,
            Courses, Restaurants, Loisirs, etc.) ainsi que votre{" "}
            <strong>Simulateur Mode Démo</strong> avec 1 000,00 € d&apos;argent
            fictif. Prochaine étape : ajouter votre premier compte courant ou
            votre Livret A.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/accounts"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2.5 transition"
            >
              Créer mon premier compte (Courant, Livret A...)
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/simulator"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold text-sm px-4 py-2.5 transition"
            >
              <FlaskConical className="h-4 w-4" />
              Tester le Mode Démo (Argent fictif)
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}