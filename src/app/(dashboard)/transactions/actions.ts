"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  AccountType,
  BillingCycle,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { eurosToCents } from "@/lib/money";
import { getUtcToday } from "@/lib/accounts";

export type TxActionResult = {
  success?: boolean;
  error?: string;
};

/**
 * Calcule l'impact réel (delta en centimes) d'une opération encaissée (SETTLED)
 * sur le solde d'un compte donné.
 * - Sur un compte Actif : Revenu = +, Dépense = -, Virement sortant = -, Virement entrant = +
 * - Sur un compte Dette (LIABILITY, stocké en positif) : Dépense/Tirage = +, Remboursement = -
 */
function computeBalanceDeltaCents(params: {
  accountType: AccountType;
  txType: TransactionType;
  status: TransactionStatus;
  amountCents: number;
  isTransferOut?: boolean | null;
}): number {
  const { accountType, txType, status, amountCents, isTransferOut } = params;
  if (status !== "SETTLED") return 0;

  const isLiability = accountType === "LIABILITY";

  if (txType === "INCOME") {
    return isLiability ? -amountCents : amountCents;
  }

  if (txType === "EXPENSE") {
    return isLiability ? amountCents : -amountCents;
  }

  // INTERNAL_TRANSFER
  if (isTransferOut) {
    return isLiability ? amountCents : -amountCents;
  }
  return isLiability ? -amountCents : amountCents;
}

/**
 * Normalise une date HTML "YYYY-MM-DD" à midi UTC pour éviter tout décalage de jour lié au fuseau horaire.
 */
function parseCalendarDate(dateStr: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error("Format de date invalide.");
  }
  return new Date(`${dateStr}T12:00:00Z`);
}

function advanceDateByFrequency(date: Date, frequency: BillingCycle): Date {
  const next = new Date(date.getTime());
  if (frequency === "WEEKLY") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === "MONTHLY") {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else if (frequency === "QUARTERLY") {
    next.setUTCMonth(next.getUTCMonth() + 3);
  } else if (frequency === "YEARLY") {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  }
  return next;
}

function revalidateFinancePaths(accountIds: string[] = []) {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/net-worth");
  for (const id of accountIds) {
    revalidatePath(`/accounts/${id}`);
  }
}

// ============================================================================
// 1. CRÉER UNE TRANSACTION (REVENU, DÉPENSE OU VIREMENT INTERNE)
// ============================================================================

const createTxSchema = z.object({
  type: z.nativeEnum(TransactionType),
  status: z.nativeEnum(TransactionStatus).default("SETTLED"),
  amount: z.string().min(1, "Veuillez saisir un montant."),
  date: z.string().min(1, "Veuillez choisir une date."),
  description: z.string().trim().max(140).optional(),
  accountId: z.string().min(1, "Veuillez sélectionner un compte."),
  toAccountId: z.string().optional(),
  categoryId: z.string().optional(),
});

export async function createTransactionAction(
  formData: FormData
): Promise<TxActionResult> {
  const user = await requireUser();

  const parsed = createTxSchema.safeParse({
    type: formData.get("type"),
    status: formData.get("status") || "SETTLED",
    amount: formData.get("amount"),
    date: formData.get("date"),
    description: (formData.get("description") as string) || undefined,
    accountId: formData.get("accountId"),
    toAccountId: (formData.get("toAccountId") as string) || undefined,
    categoryId: (formData.get("categoryId") as string) || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  let amountCents: number;
  let txDate: Date;

  try {
    amountCents = eurosToCents(parsed.data.amount);
    if (amountCents <= 0) {
      return { error: "Le montant doit être strictement supérieur à 0 €." };
    }
    txDate = parseCalendarDate(parsed.data.date);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Montant ou date invalide.",
    };
  }

  const today = getUtcToday();

  // CAS A : VIREMENT INTERNE ENTRE DEUX COMPTES DE L'UTILISATEUR
  if (parsed.data.type === "INTERNAL_TRANSFER") {
    if (!parsed.data.toAccountId) {
      return { error: "Veuillez sélectionner le compte destinataire." };
    }
    if (parsed.data.accountId === parsed.data.toAccountId) {
      return {
        error: "Le compte source et le compte destinataire doivent être différents.",
      };
    }

    const [fromAccount, toAccount] = await Promise.all([
      db.financialAccount.findFirst({
        where: { id: parsed.data.accountId, userId: user.id },
      }),
      db.financialAccount.findFirst({
        where: { id: parsed.data.toAccountId, userId: user.id },
      }),
    ]);

    if (!fromAccount || !toAccount) {
      return { error: "Un des comptes sélectionnés est introuvable." };
    }

    const pairId = randomUUID();
    const outDelta = computeBalanceDeltaCents({
      accountType: fromAccount.type,
      txType: "INTERNAL_TRANSFER",
      status: parsed.data.status,
      amountCents,
      isTransferOut: true,
    });
    const inDelta = computeBalanceDeltaCents({
      accountType: toAccount.type,
      txType: "INTERNAL_TRANSFER",
      status: parsed.data.status,
      amountCents,
      isTransferOut: false,
    });

    const baseDescription = parsed.data.description?.trim();

    await db.$transaction(async (tx) => {
      // Écriture sortante (débit compte source)
      await tx.transaction.create({
        data: {
          userId: user.id,
          accountId: fromAccount.id,
          type: "INTERNAL_TRANSFER",
          status: parsed.data.status,
          amountCents,
          date: txDate,
          description:
            baseDescription || `Virement vers ${toAccount.name}`,
          transferPairId: pairId,
          isTransferOut: true,
        },
      });

      // Écriture entrante (crédit compte destinataire)
      await tx.transaction.create({
        data: {
          userId: user.id,
          accountId: toAccount.id,
          type: "INTERNAL_TRANSFER",
          status: parsed.data.status,
          amountCents,
          date: txDate,
          description:
            baseDescription || `Virement depuis ${fromAccount.name}`,
          transferPairId: pairId,
          isTransferOut: false,
        },
      });

      if (outDelta !== 0) {
        const updatedFrom = await tx.financialAccount.update({
          where: { id: fromAccount.id },
          data: { balanceCents: { increment: outDelta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: fromAccount.id,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updatedFrom.balanceCents },
          create: {
            accountId: fromAccount.id,
            balanceCents: updatedFrom.balanceCents,
            snapshotDate: today,
          },
        });
      }

      if (inDelta !== 0) {
        const updatedTo = await tx.financialAccount.update({
          where: { id: toAccount.id },
          data: { balanceCents: { increment: inDelta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: toAccount.id,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updatedTo.balanceCents },
          create: {
            accountId: toAccount.id,
            balanceCents: updatedTo.balanceCents,
            snapshotDate: today,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "INTERNAL_TRANSFER_CREATED",
          entityType: "Transaction",
          entityId: pairId,
          metadata: {
            fromAccountId: fromAccount.id,
            toAccountId: toAccount.id,
            amountCents,
          },
        },
      });
    });

    revalidateFinancePaths([fromAccount.id, toAccount.id]);
    return { success: true };
  }

  // CAS B : REVENU OU DÉPENSE CLASSIQUE
  const account = await db.financialAccount.findFirst({
    where: { id: parsed.data.accountId, userId: user.id },
  });

  if (!account) {
    return { error: "Compte introuvable ou accès non autorisé." };
  }

  let validCategoryId: string | null = null;
  if (parsed.data.categoryId) {
    const category = await db.category.findFirst({
      where: {
        id: parsed.data.categoryId,
        userId: user.id,
        type: parsed.data.type,
      },
    });
    if (!category) {
      return { error: "Catégorie invalide pour ce type d'opération." };
    }
    validCategoryId = category.id;
  }

  const delta = computeBalanceDeltaCents({
    accountType: account.type,
    txType: parsed.data.type,
    status: parsed.data.status,
    amountCents,
  });

  await db.$transaction(async (tx) => {
    const created = await tx.transaction.create({
      data: {
        userId: user.id,
        accountId: account.id,
        categoryId: validCategoryId,
        type: parsed.data.type,
        status: parsed.data.status,
        amountCents,
        date: txDate,
        description: parsed.data.description?.trim() || null,
      },
    });

    if (delta !== 0) {
      const updatedAccount = await tx.financialAccount.update({
        where: { id: account.id },
        data: { balanceCents: { increment: delta } },
      });

      await tx.accountBalanceSnapshot.upsert({
        where: {
          accountId_snapshotDate: {
            accountId: account.id,
            snapshotDate: today,
          },
        },
        update: { balanceCents: updatedAccount.balanceCents },
        create: {
          accountId: account.id,
          balanceCents: updatedAccount.balanceCents,
          snapshotDate: today,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "TRANSACTION_CREATED",
        entityType: "Transaction",
        entityId: created.id,
        metadata: { type: created.type, amountCents },
      },
    });
  });

  revalidateFinancePaths([account.id]);
  return { success: true };
}

// ============================================================================
// 2. MODIFIER UNE TRANSACTION (REVENU OU DÉPENSE)
// ============================================================================

export async function updateTransactionAction(
  transactionId: string,
  formData: FormData
): Promise<TxActionResult> {
  const user = await requireUser();

  const existing = await db.transaction.findFirst({
    where: { id: transactionId, userId: user.id },
    include: { account: true },
  });

  if (!existing) {
    return { error: "Transaction introuvable." };
  }

  if (existing.type === "INTERNAL_TRANSFER") {
    return {
      error:
        "Pour modifier un virement interne, supprimez-le et recréez-le afin de garantir l'équilibre entre les deux comptes.",
    };
  }

  const parsed = createTxSchema.safeParse({
    type: formData.get("type"),
    status: formData.get("status") || "SETTLED",
    amount: formData.get("amount"),
    date: formData.get("date"),
    description: (formData.get("description") as string) || undefined,
    accountId: formData.get("accountId"),
    categoryId: (formData.get("categoryId") as string) || undefined,
  });

  if (!parsed.success || parsed.data.type === "INTERNAL_TRANSFER") {
    return { error: "Données de modification invalides." };
  }

  let amountCents: number;
  let txDate: Date;

  try {
    amountCents = eurosToCents(parsed.data.amount);
    if (amountCents <= 0) {
      return { error: "Le montant doit être strictement supérieur à 0 €." };
    }
    txDate = parseCalendarDate(parsed.data.date);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Montant ou date invalide.",
    };
  }

  const targetAccount = await db.financialAccount.findFirst({
    where: { id: parsed.data.accountId, userId: user.id },
  });

  if (!targetAccount) {
    return { error: "Compte cible introuvable." };
  }

  let validCategoryId: string | null = null;
  if (parsed.data.categoryId) {
    const category = await db.category.findFirst({
      where: {
        id: parsed.data.categoryId,
        userId: user.id,
        type: parsed.data.type,
      },
    });
    if (category) {
      validCategoryId = category.id;
    }
  }

  const oldDelta = computeBalanceDeltaCents({
    accountType: existing.account.type,
    txType: existing.type,
    status: existing.status,
    amountCents: existing.amountCents,
  });

  const newDelta = computeBalanceDeltaCents({
    accountType: targetAccount.type,
    txType: parsed.data.type,
    status: parsed.data.status,
    amountCents,
  });

  const today = getUtcToday();

  await db.$transaction(async (tx) => {
    await tx.transaction.update({
      where: { id: existing.id },
      data: {
        accountId: targetAccount.id,
        categoryId: validCategoryId,
        type: parsed.data.type,
        status: parsed.data.status,
        amountCents,
        date: txDate,
        description: parsed.data.description?.trim() || null,
      },
    });

    if (existing.accountId === targetAccount.id) {
      const netDelta = newDelta - oldDelta;
      if (netDelta !== 0) {
        const updated = await tx.financialAccount.update({
          where: { id: targetAccount.id },
          data: { balanceCents: { increment: netDelta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: targetAccount.id,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updated.balanceCents },
          create: {
            accountId: targetAccount.id,
            balanceCents: updated.balanceCents,
            snapshotDate: today,
          },
        });
      }
    } else {
      // L'utilisateur a changé le compte associé : annulation sur l'ancien + application sur le nouveau
      if (oldDelta !== 0) {
        const revertedOld = await tx.financialAccount.update({
          where: { id: existing.accountId },
          data: { balanceCents: { decrement: oldDelta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: existing.accountId,
              snapshotDate: today,
            },
          },
          update: { balanceCents: revertedOld.balanceCents },
          create: {
            accountId: existing.accountId,
            balanceCents: revertedOld.balanceCents,
            snapshotDate: today,
          },
        });
      }

      if (newDelta !== 0) {
        const updatedNew = await tx.financialAccount.update({
          where: { id: targetAccount.id },
          data: { balanceCents: { increment: newDelta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: targetAccount.id,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updatedNew.balanceCents },
          create: {
            accountId: targetAccount.id,
            balanceCents: updatedNew.balanceCents,
            snapshotDate: today,
          },
        });
      }
    }
  });

  revalidateFinancePaths([existing.accountId, targetAccount.id]);
  return { success: true };
}

// ============================================================================
// 3. VALIDER (ENCAISSER) UNE OPÉRATION PRÉVUE
// ============================================================================

export async function markTransactionSettledAction(
  transactionId: string
): Promise<TxActionResult> {
  const user = await requireUser();

  const existing = await db.transaction.findFirst({
    where: { id: transactionId, userId: user.id },
    include: { account: true },
  });

  if (!existing) return { error: "Transaction introuvable." };
  if (existing.status === "SETTLED") return { success: true };

  const today = getUtcToday();
  const touchedAccounts: string[] = [];

  await db.$transaction(async (tx) => {
    const targets =
      existing.type === "INTERNAL_TRANSFER" && existing.transferPairId
        ? await tx.transaction.findMany({
            where: {
              userId: user.id,
              transferPairId: existing.transferPairId,
            },
            include: { account: true },
          })
        : [existing];

    for (const item of targets) {
      if (item.status === "SETTLED") continue;
      await tx.transaction.update({
        where: { id: item.id },
        data: { status: "SETTLED" },
      });

      const delta = computeBalanceDeltaCents({
        accountType: item.account.type,
        txType: item.type,
        status: "SETTLED",
        amountCents: item.amountCents,
        isTransferOut: item.isTransferOut,
      });

      if (delta !== 0) {
        const updated = await tx.financialAccount.update({
          where: { id: item.accountId },
          data: { balanceCents: { increment: delta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: item.accountId,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updated.balanceCents },
          create: {
            accountId: item.accountId,
            balanceCents: updated.balanceCents,
            snapshotDate: today,
          },
        });
      }
      touchedAccounts.push(item.accountId);
    }
  });

  revalidateFinancePaths(touchedAccounts);
  return { success: true };
}

// ============================================================================
// 4. SUPPRIMER UNE TRANSACTION (OU LA PAIRE D'UN VIREMENT INTERNE)
// ============================================================================

export async function deleteTransactionAction(
  transactionId: string
): Promise<TxActionResult> {
  const user = await requireUser();

  const existing = await db.transaction.findFirst({
    where: { id: transactionId, userId: user.id },
    include: { account: true },
  });

  if (!existing) {
    return { error: "Transaction introuvable." };
  }

  const today = getUtcToday();
  const touchedAccounts: string[] = [];

  await db.$transaction(async (tx) => {
    const targets =
      existing.type === "INTERNAL_TRANSFER" && existing.transferPairId
        ? await tx.transaction.findMany({
            where: {
              userId: user.id,
              transferPairId: existing.transferPairId,
            },
            include: { account: true },
          })
        : [existing];

    for (const item of targets) {
      const delta = computeBalanceDeltaCents({
        accountType: item.account.type,
        txType: item.type,
        status: item.status,
        amountCents: item.amountCents,
        isTransferOut: item.isTransferOut,
      });

      await tx.transaction.delete({ where: { id: item.id } });

      if (delta !== 0) {
        const updated = await tx.financialAccount.update({
          where: { id: item.accountId },
          data: { balanceCents: { decrement: delta } },
        });
        await tx.accountBalanceSnapshot.upsert({
          where: {
            accountId_snapshotDate: {
              accountId: item.accountId,
              snapshotDate: today,
            },
          },
          update: { balanceCents: updated.balanceCents },
          create: {
            accountId: item.accountId,
            balanceCents: updated.balanceCents,
            snapshotDate: today,
          },
        });
      }
      touchedAccounts.push(item.accountId);
    }

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "TRANSACTION_DELETED",
        entityType: "Transaction",
        entityId: existing.id,
        metadata: {
          type: existing.type,
          amountCents: existing.amountCents,
          pairDeleted: targets.length > 1,
        },
      },
    });
  });

  revalidateFinancePaths(touchedAccounts);
  return { success: true };
}

// ============================================================================
// 5. CATÉGORIES PERSONNALISABLES
// ============================================================================

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom doit contenir au moins 2 caractères.")
    .max(40, "Le nom est trop long."),
  type: z.enum(["INCOME", "EXPENSE"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#64748b"),
});

export async function createCategoryAction(
  formData: FormData
): Promise<TxActionResult> {
  const user = await requireUser();

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    color: formData.get("color") || "#64748b",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Catégorie invalide." };
  }

  const duplicate = await db.category.findFirst({
    where: {
      userId: user.id,
      type: parsed.data.type,
      name: { equals: parsed.data.name, mode: "insensitive" },
    },
  });

  if (duplicate) {
    return { error: "Une catégorie portant ce nom existe déjà dans cette section." };
  }

  await db.category.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      type: parsed.data.type,
      color: parsed.data.color,
      icon: "Tag",
      isSystem: false,
    },
  });

  revalidatePath("/transactions");
  return { success: true };
}

export async function deleteCategoryAction(
  categoryId: string
): Promise<TxActionResult> {
  const user = await requireUser();

  const existing = await db.category.findFirst({
    where: { id: categoryId, userId: user.id },
  });

  if (!existing) {
    return { error: "Catégorie introuvable." };
  }

  await db.category.delete({ where: { id: existing.id } });
  revalidatePath("/transactions");
  return { success: true };
}

// ============================================================================
// 6. OPÉRATIONS RÉCURRENTES (SALAIRES, LOYERS, FACTURES...)
// ============================================================================

const recurringSchema = z.object({
  title: z.string().trim().min(2, "Veuillez saisir un libellé.").max(80),
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.string().min(1, "Veuillez saisir un montant."),
  accountId: z.string().min(1, "Veuillez sélectionner un compte."),
  categoryId: z.string().optional(),
  frequency: z.nativeEnum(BillingCycle).default("MONTHLY"),
  nextOccurrence: z.string().min(1, "Veuillez choisir la prochaine date."),
});

export async function createRecurringRuleAction(
  formData: FormData
): Promise<TxActionResult> {
  const user = await requireUser();

  const parsed = recurringSchema.safeParse({
    title: formData.get("title"),
    type: formData.get("type"),
    amount: formData.get("amount"),
    accountId: formData.get("accountId"),
    categoryId: (formData.get("categoryId") as string) || undefined,
    frequency: formData.get("frequency") || "MONTHLY",
    nextOccurrence: formData.get("nextOccurrence"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Règle invalide." };
  }

  let amountCents: number;
  let nextDate: Date;

  try {
    amountCents = eurosToCents(parsed.data.amount);
    if (amountCents <= 0) {
      return { error: "Le montant doit être supérieur à 0 €." };
    }
    nextDate = parseCalendarDate(parsed.data.nextOccurrence);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Montant ou date invalide.",
    };
  }

  const account = await db.financialAccount.findFirst({
    where: { id: parsed.data.accountId, userId: user.id },
  });
  if (!account) return { error: "Compte introuvable." };

  let validCategoryId: string | null = null;
  if (parsed.data.categoryId) {
    const cat = await db.category.findFirst({
      where: { id: parsed.data.categoryId, userId: user.id },
    });
    if (cat) validCategoryId = cat.id;
  }

  await db.recurringRule.create({
    data: {
      userId: user.id,
      accountId: account.id,
      categoryId: validCategoryId,
      type: parsed.data.type,
      title: parsed.data.title,
      amountCents,
      frequency: parsed.data.frequency,
      dayOfMonth: nextDate.getUTCDate(),
      nextOccurrence: nextDate,
      isActive: true,
    },
  });

  revalidatePath("/transactions");
  return { success: true };
}

export async function toggleRecurringRuleAction(
  ruleId: string
): Promise<TxActionResult> {
  const user = await requireUser();
  const rule = await db.recurringRule.findFirst({
    where: { id: ruleId, userId: user.id },
  });
  if (!rule) return { error: "Règle introuvable." };

  await db.recurringRule.update({
    where: { id: rule.id },
    data: { isActive: !rule.isActive },
  });

  revalidatePath("/transactions");
  return { success: true };
}

export async function deleteRecurringRuleAction(
  ruleId: string
): Promise<TxActionResult> {
  const user = await requireUser();
  const rule = await db.recurringRule.findFirst({
    where: { id: ruleId, userId: user.id },
  });
  if (!rule) return { error: "Règle introuvable." };

  await db.recurringRule.delete({ where: { id: rule.id } });
  revalidatePath("/transactions");
  return { success: true };
}

/**
 * Enregistre immédiatement l'échéance d'une règle récurrente comme transaction réelle
 * et décale automatiquement `nextOccurrence` à la période suivante.
 */
export async function applyRecurringRuleNowAction(
  ruleId: string
): Promise<TxActionResult> {
  const user = await requireUser();

  const rule = await db.recurringRule.findFirst({
    where: { id: ruleId, userId: user.id },
  });
  if (!rule) return { error: "Règle récurrente introuvable." };

  const account = await db.financialAccount.findFirst({
    where: { id: rule.accountId, userId: user.id },
  });
  if (!account) {
    return { error: "Le compte associé à cette règle n'existe plus." };
  }

  const delta = computeBalanceDeltaCents({
    accountType: account.type,
    txType: rule.type,
    status: "SETTLED",
    amountCents: rule.amountCents,
  });

  const today = getUtcToday();
  const nextDate = advanceDateByFrequency(rule.nextOccurrence, rule.frequency);

  await db.$transaction(async (tx) => {
    await tx.transaction.create({
      data: {
        userId: user.id,
        accountId: account.id,
        categoryId: rule.categoryId,
        type: rule.type,
        status: "SETTLED",
        amountCents: rule.amountCents,
        date: rule.nextOccurrence,
        description: rule.title,
        recurringRuleId: rule.id,
      },
    });

    if (delta !== 0) {
      const updated = await tx.financialAccount.update({
        where: { id: account.id },
        data: { balanceCents: { increment: delta } },
      });
      await tx.accountBalanceSnapshot.upsert({
        where: {
          accountId_snapshotDate: {
            accountId: account.id,
            snapshotDate: today,
          },
        },
        update: { balanceCents: updated.balanceCents },
        create: {
          accountId: account.id,
          balanceCents: updated.balanceCents,
          snapshotDate: today,
        },
      });
    }

    await tx.recurringRule.update({
      where: { id: rule.id },
      data: { nextOccurrence: nextDate },
    });
  });

  revalidateFinancePaths([account.id]);
  return { success: true };
}