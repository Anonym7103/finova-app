import type { AccountType } from "@prisma/client";

export interface AccountTypeMeta {
  value: AccountType;
  label: string;
  shortLabel: string;
  description: string;
  defaultColor: string;
  isLiability: boolean;
  supportsInterest: boolean;
}

export const ACCOUNT_TYPES: Record<AccountType, AccountTypeMeta> = {
  CHECKING: {
    value: "CHECKING",
    label: "Compte courant",
    shortLabel: "Courant",
    description: "Dépenses quotidiennes, salaire et prélèvements",
    defaultColor: "#10b981",
    isLiability: false,
    supportsInterest: false,
  },
  LIVRET_A: {
    value: "LIVRET_A",
    label: "Livret A",
    shortLabel: "Livret A",
    description: "Épargne réglementée (plafond de versement 22 950 €)",
    defaultColor: "#3b82f6",
    isLiability: false,
    supportsInterest: true,
  },
  SAVINGS: {
    value: "SAVINGS",
    label: "Compte épargne",
    shortLabel: "Épargne",
    description: "LDDS, LEP, PEL, livret bancaire ou réserve dédiée",
    defaultColor: "#6366f1",
    isLiability: false,
    supportsInterest: true,
  },
  CASH: {
    value: "CASH",
    label: "Espèces",
    shortLabel: "Espèces",
    description: "Liquide en portefeuille ou enveloppe à domicile",
    defaultColor: "#f59e0b",
    isLiability: false,
    supportsInterest: false,
  },
  CUSTOM: {
    value: "CUSTOM",
    label: "Compte personnalisé",
    shortLabel: "Personnalisé",
    description: "Compte titres, PEA, cagnotte ou autre compte financier",
    defaultColor: "#8b5cf6",
    isLiability: false,
    supportsInterest: true,
  },
  LIABILITY: {
    value: "LIABILITY",
    label: "Dette / Crédit",
    shortLabel: "Dette",
    description: "Crédit conso, prêt étudiant ou immobilier (déduit du patrimoine net)",
    defaultColor: "#ef4444",
    isLiability: true,
    supportsInterest: true,
  },
};

export const ACCOUNT_TYPE_LIST: AccountTypeMeta[] = Object.values(ACCOUNT_TYPES);

export const PRIORITY_BANKS = [
  { id: "credit-agricole", name: "Crédit Agricole", badge: "DSP2 / 39 caisses" },
  { id: "credit-mutuel", name: "Crédit Mutuel", badge: "DSP2 / Fédérations" },
  { id: "boursobank", name: "BoursoBank", badge: "API Open Banking" },
  { id: "revolut", name: "Revolut", badge: "API Open Banking" },
];

export const ACCOUNT_COLORS = [
  "#10b981", // Émeraude
  "#3b82f6", // Bleu
  "#6366f1", // Indigo
  "#8b5cf6", // Violet
  "#f59e0b", // Ambre
  "#ec4899", // Rose
  "#14b8a6", // Turquoise
  "#ef4444", // Rouge
  "#64748b", // Ardoise
];

/**
 * Retourne la date UTC normalisée à minuit (YYYY-MM-DD 00:00:00Z)
 * pour garantir l'unicité des snapshots journaliers.
 */
export function getUtcToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}