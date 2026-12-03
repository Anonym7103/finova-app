"use client";

import { useState, useTransition } from "react";
import type { TransactionStatus, TransactionType } from "@prisma/client";
import {
  createTransactionAction,
  updateTransactionAction,
} from "@/app/(dashboard)/transactions/actions";
import {
  X,
  TrendingDown,
  TrendingUp,
  ArrowLeftRight,
  Info,
} from "lucide-react";

export interface SimpleAccountOption {
  id: string;
  name: string;
  type: string;
  color: string;
  balanceCents: number;
}

export interface SimpleCategoryOption {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
  isSystem: boolean;
}

export interface EditableTransaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amountCents: number;
  dateIso: string; // YYYY-MM-DD
  description: string | null;
  accountId: string;
  categoryId: string | null;
}

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: SimpleAccountOption[];
  categories: SimpleCategoryOption[];
  transaction?: EditableTransaction | null;
}

export function TransactionFormModal({
  isOpen,
  onClose,
  accounts,
  categories,
  transaction,
}: TransactionFormModalProps) {
  const isEditing = Boolean(transaction);
  const [txType, setTxType] = useState<TransactionType>(
    transaction?.type ?? "EXPENSE"
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!isOpen) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const filteredCategories = categories.filter((c) => c.type === txType);
  const defaultToAccountId = accounts.length > 1 ? accounts[1].id : "";

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    formData.set("type", txType);

    startTransition(async () => {
      const result =
        isEditing && transaction
          ? await updateTransactionAction(transaction.id, formData)
          : await createTransactionAction(formData);

      if (result.error) {
        setError(result.error);
      } else {
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            {isEditing ? "Modifier la transaction" : "Nouvelle opération"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-sm text-rose-300">
              {error}
            </div>
          )}

          {/* Sélecteur de type (Dépense / Revenu / Virement interne) */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setTxType("EXPENSE")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                txType === "EXPENSE"
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <TrendingDown className="h-3.5 w-3.5" />
              Dépense
            </button>

            <button
              type="button"
              onClick={() => setTxType("INCOME")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                txType === "INCOME"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Revenu
            </button>

            <button
              type="button"
              disabled={isEditing}
              onClick={() => setTxType("INTERNAL_TRANSFER")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                txType === "INTERNAL_TRANSFER"
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Virement
            </button>
          </div>

          {txType === "INTERNAL_TRANSFER" && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3 text-xs text-sky-200 flex items-start gap-2.5">
              <Info className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
              <p>
                Les virements entre vos propres comptes déplacent vos fonds sans jamais être comptés comme un revenu ou une dépense dans vos statistiques globales.
              </p>
            </div>
          )}

          {/* Montant et Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="amount"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Montant (€)
              </label>
              <input
                id="amount"
                name="amount"
                type="text"
                inputMode="decimal"
                required
                defaultValue={
                  transaction
                    ? (transaction.amountCents / 100)
                        .toFixed(2)
                        .replace(".", ",")
                    : ""
                }
                placeholder="45,50"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="date"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Date
              </label>
              <input
                id="date"
                name="date"
                type="date"
                required
                defaultValue={transaction?.dateIso ?? todayIso}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Compte(s) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="accountId"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {txType === "INTERNAL_TRANSFER"
                  ? "Compte à débiter (Source)"
                  : "Compte associé"}
              </label>
              <select
                id="accountId"
                name="accountId"
                required
                defaultValue={transaction?.accountId ?? accounts[0]?.id ?? ""}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            {txType === "INTERNAL_TRANSFER" ? (
              <div>
                <label
                  htmlFor="toAccountId"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Compte à créditer (Destination)
                </label>
                <select
                  id="toAccountId"
                  name="toAccountId"
                  required
                  defaultValue={defaultToAccountId}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="categoryId"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Catégorie
                </label>
                <select
                  id="categoryId"
                  name="categoryId"
                  defaultValue={
                    transaction?.categoryId ?? filteredCategories[0]?.id ?? ""
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Sans catégorie</option>
                  {filteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Description et Statut */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="description"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Description{" "}
                <span className="text-slate-500">(facultatif)</span>
              </label>
              <input
                id="description"
                name="description"
                type="text"
                defaultValue={transaction?.description ?? ""}
                placeholder={
                  txType === "INCOME"
                    ? "Ex: Salaire mensuel, Prime, Remboursement..."
                    : txType === "INTERNAL_TRANSFER"
                      ? "Ex: Épargne mensuelle vers Livret A"
                      : "Ex: Courses Carrefour, Restaurant..."
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="status"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Statut
              </label>
              <select
                id="status"
                name="status"
                defaultValue={transaction?.status ?? "SETTLED"}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="SETTLED">Encaissée</option>
                <option value="PLANNED">Prévue (future)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
            >
              {isPending
                ? "Enregistrement..."
                : isEditing
                  ? "Enregistrer"
                  : txType === "INTERNAL_TRANSFER"
                    ? "Effectuer le virement"
                    : "Ajouter l'opération"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}