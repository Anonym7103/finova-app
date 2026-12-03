"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { AccountType } from "@prisma/client";
import { ACCOUNT_TYPES, PRIORITY_BANKS } from "@/lib/accounts";
import { formatBpsRate, formatCents } from "@/lib/money";
import { deleteAccountAction } from "@/app/(dashboard)/accounts/actions";
import {
  AccountFormModal,
  type EditableAccount,
} from "@/components/accounts/AccountFormModal";
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUpRight,
  Landmark,
  ShieldCheck,
  RefreshCw,
  Building2,
} from "lucide-react";

export interface AccountSummaryItem extends EditableAccount {
  currency: string;
  transactionsCount: number;
  bankConnectionName: string | null;
}

interface AccountsManagerProps {
  accounts: AccountSummaryItem[];
  currency: string;
}

export function AccountsManager({ accounts, currency }: AccountsManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<EditableAccount | null>(
    null
  );
  const [openBankingInfo, setOpenBankingInfo] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  const totalAssetsCents = accounts
    .filter((a) => a.includeInNetWorth && a.type !== "LIABILITY")
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const totalLiabilitiesCents = accounts
    .filter((a) => a.includeInNetWorth && a.type === "LIABILITY")
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const netWorthCents = totalAssetsCents - totalLiabilitiesCents;

  function openCreateModal() {
    setEditingAccount(null);
    setModalOpen(true);
  }

  function openEditModal(account: AccountSummaryItem) {
    setEditingAccount(account);
    setModalOpen(true);
  }

  function handleDelete(account: AccountSummaryItem) {
    const confirmed = window.confirm(
      `Supprimer définitivement le compte « ${account.name} » ainsi que ses ${account.transactionsCount} transaction(s) associée(s) ?`
    );
    if (!confirmed) return;

    startDeleteTransition(async () => {
      await deleteAccountAction(account.id);
    });
  }

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Comptes bancaires
          </h1>
          <p className="text-sm text-slate-400">
            Gérez vos comptes courants, livrets, épargne, espèces et connexions bancaires.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2.5 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Ajouter un compte
        </button>
      </div>

      {/* Synthèse rapide Actifs / Dettes / Net */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-400 mb-1">
            Total des actifs financiers
          </p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">
            {formatCents(totalAssetsCents, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Comptes courants, Livret A, épargne et espèces
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-400 mb-1">
            Dettes & Crédits en cours
          </p>
          <p className="text-2xl font-bold text-rose-400 tabular-nums">
            {totalLiabilitiesCents > 0
              ? `-${formatCents(totalLiabilitiesCents, currency)}`
              : formatCents(0, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Séparés du patrimoine financier brut
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-emerald-500/25 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300 mb-1">
              Patrimoine financier net
            </p>
            <Link
              href="/net-worth"
              className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
            >
              Analyser <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {formatCents(netWorthCents, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {accounts.length} compte(s) configuré(s)
          </p>
        </div>
      </div>

      {/* Grille des comptes */}
      {accounts.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-700 p-10 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-800 flex items-center justify-center text-emerald-400 mb-4">
            <Landmark className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-white mb-1">
            Aucun compte enregistré pour le moment
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
            Commencez par ajouter votre compte courant principal, votre Livret A ou vos espèces. Vous pourrez suivre leur solde, leurs opérations et leur évolution.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-5 py-2.5 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Créer mon premier compte
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map((account) => {
            const meta = ACCOUNT_TYPES[account.type];
            const isLiability = account.type === "LIABILITY";

            return (
              <div
                key={account.id}
                className="group rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 p-5 flex flex-col justify-between transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: account.color }}
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/accounts/${account.id}`}
                          className="text-base font-semibold text-white hover:text-emerald-400 transition truncate block"
                        >
                          {account.name}
                        </Link>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-slate-400">
                            {meta.label}
                          </span>
                          {account.interestRateBps != null && (
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300">
                              {formatBpsRate(account.interestRateBps)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(account)}
                        title="Modifier"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDelete(account)}
                        title="Supprimer"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p
                    className={`text-2xl font-bold tabular-nums ${
                      isLiability ? "text-rose-400" : "text-white"
                    }`}
                  >
                    {isLiability ? "-" : ""}
                    {formatCents(account.balanceCents, account.currency)}
                  </p>

                  {account.capLimitCents != null && account.capLimitCents > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Remplissage du plafond</span>
                        <span className="tabular-nums">
                          {Math.min(
                            100,
                            Math.round(
                              (account.balanceCents / account.capLimitCents) *
                                100
                            )
                          )}{" "}
                          % de {formatCents(account.capLimitCents, account.currency)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                0,
                                (account.balanceCents / account.capLimitCents) *
                                  100
                              )
                            )}%`,
                            backgroundColor: account.color,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    {account.bankConnectionName
                      ? `Synchro : ${account.bankConnectionName}`
                      : "Suivi manuel"}
                    {" • "}
                    {account.transactionsCount} op.
                  </span>
                  <Link
                    href={`/accounts/${account.id}`}
                    className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    Fiche compte <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Module Connexion Bancaire Automatique (Open Banking DSP2) */}
      <section className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">
                Connexion bancaire automatique (Open Banking DSP2)
              </h2>
            </div>
            <p className="text-xs text-slate-400 max-w-2xl">
              En complément de la saisie manuelle, l&apos;architecture est prête pour synchroniser automatiquement vos soldes et transactions via un agrégateur agréé ACPR (Bridge / Powens), sans jamais stocker vos identifiants bancaires.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start text-[11px] font-semibold px-3 py-1.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
            Connecteur prévu à l&apos;Étape 10
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRIORITY_BANKS.map((bank) => (
            <button
              key={bank.id}
              type="button"
              onClick={() =>
                setOpenBankingInfo(
                  `Le connecteur DSP2 sécurisé pour ${bank.name} sera branché à l'Étape 10 (via API Bridge/Powens). En attendant, vous pouvez créer votre compte ${bank.name} en saisie manuelle et y associer la synchronisation ultérieurement.`
                )
              }
              className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500/40 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">{bank.name}</p>
                  <p className="text-[11px] text-slate-500">{bank.badge}</p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-500" />
            </button>
          ))}
        </div>

        {openBankingInfo && (
          <div className="mt-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-xs text-emerald-200 flex items-start justify-between gap-4">
            <p>{openBankingInfo}</p>
            <button
              type="button"
              onClick={() => setOpenBankingInfo(null)}
              className="text-emerald-400 hover:text-white shrink-0 font-medium cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}
      </section>

      {/* Modale Création / Édition */}
      <AccountFormModal
        key={editingAccount?.id ?? (modalOpen ? "new" : "closed")}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        account={editingAccount}
      />
    </div>
  );
}