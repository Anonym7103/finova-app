"use client";

import { useState, useTransition } from "react";
import type { AccountType } from "@prisma/client";
import {
  ACCOUNT_COLORS,
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LIST,
} from "@/lib/accounts";
import {
  createAccountAction,
  updateAccountAction,
} from "@/app/(dashboard)/accounts/actions";
import { X, Landmark } from "lucide-react";

export interface EditableAccount {
  id: string;
  name: string;
  type: AccountType;
  balanceCents: number;
  interestRateBps: number | null;
  capLimitCents: number | null;
  color: string;
  includeInNetWorth: boolean;
}

interface AccountFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  account?: EditableAccount | null;
}

export function AccountFormModal({
  isOpen,
  onClose,
  account,
}: AccountFormModalProps) {
  const isEditing = Boolean(account);
  const [selectedType, setSelectedType] = useState<AccountType>(
    account?.type ?? "CHECKING"
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    account?.color ?? ACCOUNT_TYPES[account?.type ?? "CHECKING"].defaultColor
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!isOpen) return null;

  const typeMeta = ACCOUNT_TYPES[selectedType];

  function handleTypeChange(newType: AccountType) {
    setSelectedType(newType);
    if (!isEditing) {
      setSelectedColor(ACCOUNT_TYPES[newType].defaultColor);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    formData.set("color", selectedColor);

    startTransition(async () => {
      const result = isEditing && account
        ? await updateAccountAction(account.id, formData)
        : await createAccountAction(formData);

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
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Landmark className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-white">
              {isEditing ? "Modifier le compte" : "Ajouter un compte financier"}
            </h2>
          </div>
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

          {/* Type de compte */}
          <div>
            <label
              htmlFor="type"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Type de compte
            </label>
            <select
              id="type"
              name="type"
              value={selectedType}
              onChange={(e) => handleTypeChange(e.target.value as AccountType)}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
            >
              {ACCOUNT_TYPE_LIST.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">{typeMeta.description}</p>
          </div>

          {/* Nom du compte */}
          <div>
            <label
              htmlFor="name"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Nom du compte
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              defaultValue={account?.name ?? ""}
              placeholder={
                selectedType === "LIVRET_A"
                  ? "Ex: Livret A Crédit Agricole"
                  : selectedType === "CHECKING"
                    ? "Ex: Compte courant BoursoBank"
                    : "Ex: Mon compte épargne"
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Solde */}
          <div>
            <label
              htmlFor="balance"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {typeMeta.isLiability
                ? "Montant restant dû (€)"
                : isEditing
                  ? "Solde actuel (€)"
                  : "Solde initial (€)"}
            </label>
            <input
              id="balance"
              name="balance"
              type="text"
              inputMode="decimal"
              required
              defaultValue={
                account ? (account.balanceCents / 100).toFixed(2).replace(".", ",") : "0,00"
              }
              placeholder="2000,00"
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {typeMeta.isLiability && (
              <p className="text-xs text-amber-400/90 mt-1">
                Saisissez le montant en positif : il sera automatiquement déduit de votre patrimoine net.
              </p>
            )}
          </div>

          {/* Champs spécifiques taux / plafond pour Livret A, Épargne, Dettes */}
          {typeMeta.supportsInterest && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="interestRate"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Taux annuel (%){" "}
                  <span className="text-slate-500">(facultatif)</span>
                </label>
                <input
                  id="interestRate"
                  name="interestRate"
                  type="text"
                  inputMode="decimal"
                  defaultValue={
                    account?.interestRateBps != null
                      ? (account.interestRateBps / 100).toString().replace(".", ",")
                      : selectedType === "LIVRET_A"
                        ? "2,4"
                        : ""
                  }
                  placeholder="Ex: 2,4"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="capLimit"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Plafond de versement (€)
                </label>
                <input
                  id="capLimit"
                  name="capLimit"
                  type="text"
                  inputMode="decimal"
                  defaultValue={
                    account?.capLimitCents != null
                      ? (account.capLimitCents / 100).toString()
                      : selectedType === "LIVRET_A"
                        ? "22950"
                        : ""
                  }
                  placeholder={selectedType === "LIVRET_A" ? "22950" : "Aucun"}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {/* Sélecteur de couleur */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Couleur d&apos;identification
            </span>
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSelectedColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-7 w-7 rounded-full transition cursor-pointer ${
                    selectedColor === hex
                      ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110"
                      : "opacity-75 hover:opacity-100"
                  }`}
                  aria-label={`Choisir la couleur ${hex}`}
                />
              ))}
            </div>
          </div>

          {/* Inclusion dans le patrimoine */}
          <label className="flex items-center gap-3 pt-1 cursor-pointer">
            <input
              type="checkbox"
              name="includeInNetWorth"
              defaultChecked={account?.includeInNetWorth ?? true}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-emerald-500"
            />
            <span className="text-xs text-slate-300">
              Inclure ce compte dans le calcul du patrimoine total global
            </span>
          </label>

          {/* Boutons d'action */}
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
                  ? "Enregistrer les modifications"
                  : "Créer le compte"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}