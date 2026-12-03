"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type {
  BillingCycle,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";
import { formatCents } from "@/lib/money";
import { ACCOUNT_COLORS } from "@/lib/accounts";
import {
  applyRecurringRuleNowAction,
  createCategoryAction,
  createRecurringRuleAction,
  deleteCategoryAction,
  deleteRecurringRuleAction,
  deleteTransactionAction,
  markTransactionSettledAction,
  toggleRecurringRuleAction,
} from "@/app/(dashboard)/transactions/actions";
import {
  TransactionFormModal,
  type EditableTransaction,
  type SimpleAccountOption,
  type SimpleCategoryOption,
} from "@/components/transactions/TransactionFormModal";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
  Repeat,
  Tag,
  CheckCircle2,
  Play,
  Pause,
  CalendarClock,
  Landmark,
} from "lucide-react";

export interface TransactionRowItem {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amountCents: number;
  dateIso: string; // YYYY-MM-DD
  description: string | null;
  accountId: string;
  accountName: string;
  accountColor: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  transferPairId: string | null;
  isTransferOut: boolean | null;
}

export interface RecurringRuleItem {
  id: string;
  title: string;
  type: TransactionType;
  amountCents: number;
  frequency: BillingCycle;
  nextOccurrenceIso: string;
  isActive: boolean;
  accountId: string;
  accountName: string;
  categoryName: string | null;
}

interface TransactionsManagerProps {
  accounts: SimpleAccountOption[];
  categories: SimpleCategoryOption[];
  transactions: TransactionRowItem[];
  recurringRules: RecurringRuleItem[];
  currency: string;
}

const FREQUENCY_LABELS: Record<BillingCycle, string> = {
  WEEKLY: "Hebdomadaire",
  MONTHLY: "Mensuelle",
  QUARTERLY: "Trimestrielle",
  YEARLY: "Annuelle",
};

export function TransactionsManager({
  accounts,
  categories,
  transactions,
  recurringRules,
  currency,
}: TransactionsManagerProps) {
  const [activeTab, setActiveTab] = useState<
    "history" | "recurring" | "categories"
  >("history");

  // Modale transaction
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null);

  // Filtres historique
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [filterAccountId, setFilterAccountId] = useState<string>("ALL");
  const [filterCategoryId, setFilterCategoryId] = useState<string>("ALL");
  const [filterMonth, setFilterMonth] = useState<string>(""); // "" = toutes les périodes

  // États formulaires Catégories & Récurrences
  const [catType, setCatType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [catColor, setCatColor] = useState<string>("#10b981");
  const [catError, setCatError] = useState<string | null>(null);

  const [recType, setRecType] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [recError, setRecError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== "ALL" && tx.type !== filterType) return false;
      if (filterAccountId !== "ALL" && tx.accountId !== filterAccountId)
        return false;
      if (filterCategoryId !== "ALL" && tx.categoryId !== filterCategoryId)
        return false;
      if (filterMonth && !tx.dateIso.startsWith(filterMonth)) return false;

      if (q) {
        const haystack = [
          tx.description ?? "",
          tx.categoryName ?? "",
          tx.accountName,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    searchQuery,
    filterType,
    filterAccountId,
    filterCategoryId,
    filterMonth,
  ]);

  // Totaux de la sélection filtrée (virements internes strictement exclus des revenus/dépenses !)
  const summary = useMemo(() => {
    let incomeCents = 0;
    let expenseCents = 0;
    let transferVolumeCents = 0;

    for (const tx of filteredTransactions) {
      if (tx.status !== "SETTLED") continue;
      if (tx.type === "INCOME") incomeCents += tx.amountCents;
      else if (tx.type === "EXPENSE") expenseCents += tx.amountCents;
      else if (tx.type === "INTERNAL_TRANSFER" && tx.isTransferOut) {
        transferVolumeCents += tx.amountCents;
      }
    }

    return {
      incomeCents,
      expenseCents,
      netCents: incomeCents - expenseCents,
      transferVolumeCents,
    };
  }, [filteredTransactions]);

  function openNewTx() {
    setEditingTx(null);
    setModalOpen(true);
  }

  function openEditTx(tx: TransactionRowItem) {
    setEditingTx({
      id: tx.id,
      type: tx.type,
      status: tx.status,
      amountCents: tx.amountCents,
      dateIso: tx.dateIso,
      description: tx.description,
      accountId: tx.accountId,
      categoryId: tx.categoryId,
    });
    setModalOpen(true);
  }

  function handleDeleteTx(tx: TransactionRowItem) {
    const msg =
      tx.type === "INTERNAL_TRANSFER"
        ? "Supprimer ce virement interne ? Les deux écritures (compte débité et compte crédité) seront annulées."
        : "Supprimer cette transaction ? Le solde du compte sera automatiquement réajusté.";
    if (!window.confirm(msg)) return;

    startTransition(async () => {
      await deleteTransactionAction(tx.id);
    });
  }

  function handleSettleTx(txId: string) {
    startTransition(async () => {
      await markTransactionSettledAction(txId);
    });
  }

  function handleCreateCategory(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCatError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set("type", catType);
    formData.set("color", catColor);

    startTransition(async () => {
      const res = await createCategoryAction(formData);
      if (res.error) setCatError(res.error);
      else form.reset();
    });
  }

  function handleDeleteCategory(id: string, name: string) {
    if (!window.confirm(`Supprimer la catégorie « ${name} » ?`)) return;
    startTransition(async () => {
      await deleteCategoryAction(id);
    });
  }

  function handleCreateRecurring(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set("type", recType);

    startTransition(async () => {
      const res = await createRecurringRuleAction(formData);
      if (res.error) setRecError(res.error);
      else form.reset();
    });
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Transactions & Flux
          </h1>
          <p className="text-sm text-slate-400">
            Gérez vos revenus, dépenses, virements internes, opérations récurrentes et catégories.
          </p>
        </div>

        <button
          type="button"
          disabled={accounts.length === 0}
          onClick={openNewTx}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-sm px-4 py-2.5 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Nouvelle opération
        </button>
      </div>

      {/* Alerte si aucun compte n'existe encore */}
      {accounts.length === 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Landmark className="h-5 w-5 text-amber-400 shrink-0" />
            <p className="text-sm text-amber-200">
              Créez d&apos;abord au moins un compte bancaire pour pouvoir enregistrer vos revenus et dépenses.
            </p>
          </div>
          <Link
            href="/accounts"
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold shrink-0 text-center"
          >
            Créer un compte
          </Link>
        </div>
      )}

      {/* Onglets de navigation interne */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "history"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Historique ({transactions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("recurring")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "recurring"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Repeat className="h-4 w-4" />
          Opérations récurrentes ({recurringRules.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("categories")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "categories"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Tag className="h-4 w-4" />
          Catégories ({categories.length})
        </button>
      </div>

      {/* ===================================================================== */}
      {/* ONGLET 1 : HISTORIQUE, RECHERCHE & FILTRES                            */}
      {/* ===================================================================== */}
      {activeTab === "history" && (
        <div className="space-y-6">
          {/* KPIs de la sélection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <p className="text-xs text-slate-400 mb-1">Revenus (encaissés)</p>
              <p className="text-xl font-bold text-emerald-400 tabular-nums">
                +{formatCents(summary.incomeCents, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <p className="text-xs text-slate-400 mb-1">Dépenses (encaissées)</p>
              <p className="text-xl font-bold text-rose-400 tabular-nums">
                -{formatCents(summary.expenseCents, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <p className="text-xs text-slate-400 mb-1">Flux net réel</p>
              <p
                className={`text-xl font-bold tabular-nums ${
                  summary.netCents >= 0 ? "text-white" : "text-rose-400"
                }`}
              >
                {summary.netCents >= 0 ? "+" : ""}
                {formatCents(summary.netCents, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <p className="text-xs text-slate-400 mb-1">
                Virements internes (neutres)
              </p>
              <p className="text-xl font-bold text-sky-400 tabular-nums">
                {formatCents(summary.transferVolumeCents, currency)}
              </p>
            </div>
          </div>

          {/* Barre de recherche et filtres */}
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un libellé..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Tous les types</option>
              <option value="INCOME">Revenus uniquement</option>
              <option value="EXPENSE">Dépenses uniquement</option>
              <option value="INTERNAL_TRANSFER">Virements internes</option>
            </select>

            <select
              value={filterAccountId}
              onChange={(e) => setFilterAccountId(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Tous les comptes</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>

            <select
              value={filterCategoryId}
              onChange={(e) => setFilterCategoryId(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Toutes les catégories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              title="Filtrer par mois"
            />
          </div>

          {/* Tableau de l'historique */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            {filteredTransactions.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Aucune transaction ne correspond à vos critères actuels.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {filteredTransactions.map((tx) => {
                  const isTransfer = tx.type === "INTERNAL_TRANSFER";
                  const isPositive =
                    tx.type === "INCOME" ||
                    (isTransfer && tx.isTransferOut === false);

                  return (
                    <div
                      key={tx.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition"
                    >
                      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                        <div
                          className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isTransfer
                              ? "bg-sky-500/15 text-sky-400"
                              : tx.type === "INCOME"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {isTransfer ? (
                            <ArrowLeftRight className="h-4 w-4" />
                          ) : tx.type === "INCOME" ? (
                            <TrendingUp className="h-4 w-4" />
                          ) : (
                            <TrendingDown className="h-4 w-4" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-white truncate">
                              {tx.description ||
                                tx.categoryName ||
                                (isTransfer
                                  ? "Virement interne"
                                  : "Opération sans libellé")}
                            </p>
                            {tx.status === "PLANNED" && (
                              <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                Prévue
                              </span>
                            )}
                            {isTransfer && (
                              <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                                {tx.isTransferOut
                                  ? "Virement sortant"
                                  : "Virement entrant"}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                            <span>
                              {new Date(
                                `${tx.dateIso}T12:00:00Z`
                              ).toLocaleDateString("fr-FR")}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: tx.accountColor }}
                              />
                              {tx.accountName}
                            </span>
                            {tx.categoryName && (
                              <>
                                <span>•</span>
                                <span
                                  className="px-1.5 py-0.5 rounded text-[11px]"
                                  style={{
                                    backgroundColor: `${tx.categoryColor ?? "#64748b"}22`,
                                    color: tx.categoryColor ?? "#cbd5e1",
                                  }}
                                >
                                  {tx.categoryName}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            isTransfer
                              ? "text-sky-400"
                              : isPositive
                                ? "text-emerald-400"
                                : "text-rose-400"
                          }`}
                        >
                          {isPositive ? "+" : "-"}
                          {formatCents(tx.amountCents, currency)}
                        </p>

                        <div className="flex items-center gap-1">
                          {tx.status === "PLANNED" && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleSettleTx(tx.id)}
                              title="Marquer comme encaissée"
                              className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 transition cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          {!isTransfer && (
                            <button
                              type="button"
                              onClick={() => openEditTx(tx)}
                              title="Modifier"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDeleteTx(tx)}
                            title="Supprimer"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ONGLET 2 : OPÉRATIONS RÉCURRENTES (SALAIRE, LOYER, FACTURES)          */}
      {/* ===================================================================== */}
      {activeTab === "recurring" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Formulaire nouvelle récurrence */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 h-fit">
            <h2 className="text-base font-semibold text-white mb-1">
              Nouvelle opération récurrente
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Programmez vos salaires, loyers ou factures régulières. Elles apparaîtront aussi dans le Calendrier financier.
            </p>

            {recError && (
              <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {recError}
              </div>
            )}

            <form onSubmit={handleCreateRecurring} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setRecType("INCOME")}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    recType === "INCOME"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400"
                  }`}
                >
                  Revenu récurrent
                </button>
                <button
                  type="button"
                  onClick={() => setRecType("EXPENSE")}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    recType === "EXPENSE"
                      ? "bg-rose-500/20 text-rose-300"
                      : "text-slate-400"
                  }`}
                >
                  Dépense récurrente
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Libellé
                </label>
                <input
                  name="title"
                  required
                  placeholder={
                    recType === "INCOME"
                      ? "Ex: Salaire mensuel"
                      : "Ex: Loyer appartement"
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Montant (€)
                  </label>
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    placeholder="2000,00"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Fréquence
                  </label>
                  <select
                    name="frequency"
                    defaultValue="MONTHLY"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="MONTHLY">Mensuelle</option>
                    <option value="WEEKLY">Hebdomadaire</option>
                    <option value="QUARTERLY">Trimestrielle</option>
                    <option value="YEARLY">Annuelle</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Compte associé
                </label>
                <select
                  name="accountId"
                  required
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Catégorie
                  </label>
                  <select
                    name="categoryId"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Aucune</option>
                    {categories
                      .filter((c) => c.type === recType)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Prochaine date
                  </label>
                  <input
                    name="nextOccurrence"
                    type="date"
                    required
                    defaultValue={todayIso}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending || accounts.length === 0}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition cursor-pointer"
              >
                Créer la règle récurrente
              </button>
            </form>
          </div>

          {/* Liste des règles récurrentes */}
          <div className="lg:col-span-2 rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-semibold text-white">
                Échéances programmées
              </h2>
            </div>

            {recurringRules.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Aucune opération récurrente enregistrée. Ajoutez par exemple votre salaire ou votre loyer à gauche.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {recurringRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-white">
                          {rule.title}
                        </p>
                        <span
                          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                            rule.isActive
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {rule.isActive ? "Actif" : "En pause"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          Prochaine :{" "}
                          {new Date(
                            `${rule.nextOccurrenceIso}T12:00:00Z`
                          ).toLocaleDateString("fr-FR")}
                        </span>
                        <span>•</span>
                        <span>{FREQUENCY_LABELS[rule.frequency]}</span>
                        <span>•</span>
                        <span>{rule.accountName}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          rule.type === "INCOME"
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {rule.type === "INCOME" ? "+" : "-"}
                        {formatCents(rule.amountCents, currency)}
                      </p>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await applyRecurringRuleNowAction(rule.id);
                          })
                        }
                        title="Enregistrer cette échéance maintenant"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-medium transition cursor-pointer"
                      >
                        Enregistrer
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await toggleRecurringRuleAction(rule.id);
                          })
                        }
                        title={rule.isActive ? "Mettre en pause" : "Réactiver"}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                      >
                        {rule.isActive ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Supprimer la règle « ${rule.title} » ?`
                            )
                          )
                            return;
                          startTransition(async () => {
                            await deleteRecurringRuleAction(rule.id);
                          });
                        }}
                        title="Supprimer"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ONGLET 3 : CATÉGORIES PERSONNALISABLES                                */}
      {/* ===================================================================== */}
      {activeTab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 h-fit">
            <h2 className="text-base font-semibold text-white mb-1">
              Créer une catégorie
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Personnalisez vos catégories de revenus et de dépenses pour vos budgets et analyses.
            </p>

            {catError && (
              <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {catError}
              </div>
            )}

            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCatType("EXPENSE")}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    catType === "EXPENSE"
                      ? "bg-rose-500/20 text-rose-300"
                      : "text-slate-400"
                  }`}
                >
                  Dépense
                </button>
                <button
                  type="button"
                  onClick={() => setCatType("INCOME")}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    catType === "INCOME"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400"
                  }`}
                >
                  Revenu
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Nom de la catégorie
                </label>
                <input
                  name="name"
                  required
                  placeholder="Ex: Animaux, Freelance, Vacances..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <span className="block text-xs text-slate-300 mb-2">
                  Couleur
                </span>
                <div className="flex flex-wrap gap-2">
                  {ACCOUNT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCatColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-6 rounded-full cursor-pointer ${
                        catColor === hex
                          ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900"
                          : "opacity-75 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition cursor-pointer"
              >
                Ajouter la catégorie
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
            {(["EXPENSE", "INCOME"] as const).map((sectionType) => (
              <div
                key={sectionType}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5"
              >
                <h3 className="text-sm font-semibold text-white mb-3">
                  {sectionType === "EXPENSE"
                    ? "Catégories de dépenses"
                    : "Catégories de revenus"}
                </h3>
                <div className="space-y-2">
                  {categories
                    .filter((c) => c.type === sectionType)
                    .map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="text-xs font-medium text-slate-200">
                            {cat.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteCategory(cat.id, cat.name)}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Supprimer cette catégorie"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modale de création / modification d'opération */}
      <TransactionFormModal
        key={editingTx?.id ?? (modalOpen ? "new-tx" : "closed-tx")}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        accounts={accounts}
        categories={categories}
        transaction={editingTx}
      />
    </div>
  );
}