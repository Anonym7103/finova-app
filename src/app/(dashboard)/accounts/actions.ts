"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { AccountType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { eurosToCents, LIVRET_A_LEGAL_CAP_CENTS } from "@/lib/money";
import { getUtcToday } from "@/lib/accounts";

const accountFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom du compte doit contenir au moins 2 caractères.")
    .max(60, "Le nom du compte est trop long."),
  type: z.nativeEnum(AccountType),
  balance: z.string().min(1, "Veuillez indiquer un solde."),
  interestRate: z.string().optional(),
  capLimit: z.string().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur invalide.").default("#10b981"),
  includeInNetWorth: z.boolean().default(true),
});

export type AccountActionResult = {
  success?: boolean;
  error?: string;
};

function parseOptionalRateBps(raw?: string): number | null {
  if (!raw || raw.trim() === "") return null;
  const normalized = raw.trim().replace(",", ".");
  const parsed = Number.parseFloat(normalized);
  if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
    throw new Error("Le taux annuel doit être compris entre 0 % et 100 %.");
  }
  return Math.round(parsed * 100); // 3,00 % -> 300 bps
}

function parseOptionalCapCents(raw: string | undefined, type: AccountType): number | null {
  if (!raw || raw.trim() === "") {
    return type === "LIVRET_A" ? LIVRET_A_LEGAL_CAP_CENTS : null;
  }
  const cents = eurosToCents(raw);
  if (cents < 0) {
    throw new Error("Le plafond ne peut pas être négatif.");
  }
  return cents;
}

export async function createAccountAction(
  formData: FormData
): Promise<AccountActionResult> {
  const user = await requireUser();

  const parsed = accountFormSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    balance: formData.get("balance"),
    interestRate: formData.get("interestRate") || undefined,
    capLimit: formData.get("capLimit") || undefined,
    color: formData.get("color") || "#10b981",
    includeInNetWorth: formData.get("includeInNetWorth") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  let balanceCents: number;
  let interestRateBps: number | null;
  let capLimitCents: number | null;

  try {
    balanceCents = eurosToCents(parsed.data.balance);
    if (parsed.data.type === "LIABILITY" && balanceCents < 0) {
      balanceCents = Math.abs(balanceCents);
    }
    interestRateBps = parseOptionalRateBps(parsed.data.interestRate);
    capLimitCents = parseOptionalCapCents(parsed.data.capLimit, parsed.data.type);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Montant ou taux invalide.",
    };
  }

  const today = getUtcToday();

  await db.$transaction(async (tx) => {
    const account = await tx.financialAccount.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        type: parsed.data.type,
        currency: user.currency,
        initialBalanceCents: balanceCents,
        balanceCents,
        interestRateBps,
        capLimitCents,
        color: parsed.data.color,
        includeInNetWorth: parsed.data.includeInNetWorth,
      },
    });

    // Premier point d'historique pour les graphiques d'évolution
    await tx.accountBalanceSnapshot.create({
      data: {
        accountId: account.id,
        balanceCents,
        snapshotDate: today,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "ACCOUNT_CREATED",
        entityType: "FinancialAccount",
        entityId: account.id,
        metadata: {
          name: account.name,
          type: account.type,
          initialBalanceCents: balanceCents,
        },
      },
    });
  });

  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/net-worth");

  return { success: true };
}

export async function updateAccountAction(
  accountId: string,
  formData: FormData
): Promise<AccountActionResult> {
  const user = await requireUser();

  const existing = await db.financialAccount.findFirst({
    where: { id: accountId, userId: user.id },
  });

  if (!existing) {
    return { error: "Compte introuvable ou accès non autorisé." };
  }

  const parsed = accountFormSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    balance: formData.get("balance"),
    interestRate: formData.get("interestRate") || undefined,
    capLimit: formData.get("capLimit") || undefined,
    color: formData.get("color") || existing.color,
    includeInNetWorth: formData.get("includeInNetWorth") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  let balanceCents: number;
  let interestRateBps: number | null;
  let capLimitCents: number | null;

  try {
    balanceCents = eurosToCents(parsed.data.balance);
    if (parsed.data.type === "LIABILITY" && balanceCents < 0) {
      balanceCents = Math.abs(balanceCents);
    }
    interestRateBps = parseOptionalRateBps(parsed.data.interestRate);
    capLimitCents = parseOptionalCapCents(parsed.data.capLimit, parsed.data.type);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Montant ou taux invalide.",
    };
  }

  const today = getUtcToday();

  await db.$transaction(async (tx) => {
    await tx.financialAccount.update({
      where: { id: existing.id },
      data: {
        name: parsed.data.name,
        type: parsed.data.type,
        balanceCents,
        interestRateBps,
        capLimitCents,
        color: parsed.data.color,
        includeInNetWorth: parsed.data.includeInNetWorth,
      },
    });

    // Mise à jour du snapshot du jour pour refléter la nouvelle valeur
    await tx.accountBalanceSnapshot.upsert({
      where: {
        accountId_snapshotDate: {
          accountId: existing.id,
          snapshotDate: today,
        },
      },
      update: { balanceCents },
      create: {
        accountId: existing.id,
        balanceCents,
        snapshotDate: today,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "ACCOUNT_UPDATED",
        entityType: "FinancialAccount",
        entityId: existing.id,
        metadata: {
          name: parsed.data.name,
          previousBalanceCents: existing.balanceCents,
          newBalanceCents: balanceCents,
        },
      },
    });
  });

  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath(`/accounts/${existing.id}`);
  revalidatePath("/net-worth");

  return { success: true };
}

export async function deleteAccountAction(
  accountId: string
): Promise<AccountActionResult> {
  const user = await requireUser();

  const existing = await db.financialAccount.findFirst({
    where: { id: accountId, userId: user.id },
  });

  if (!existing) {
    return { error: "Compte introuvable ou accès non autorisé." };
  }

  await db.$transaction(async (tx) => {
    await tx.financialAccount.delete({
      where: { id: existing.id },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "ACCOUNT_DELETED",
        entityType: "FinancialAccount",
        entityId: existing.id,
        metadata: { name: existing.name, type: existing.type },
      },
    });
  });

  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/net-worth");

  return { success: true };
}