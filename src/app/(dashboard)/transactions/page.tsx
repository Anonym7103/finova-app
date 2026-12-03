import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  TransactionsManager,
  type RecurringRuleItem,
  type TransactionRowItem,
} from "@/components/transactions/TransactionsManager";

export default async function TransactionsPage() {
  const user = await requireUser();

  const [accounts, categories, transactions, recurringRules] =
    await Promise.all([
      db.financialAccount.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      }),
      db.category.findMany({
        where: { userId: user.id },
        orderBy: [{ type: "asc" }, { name: "asc" }],
      }),
      db.transaction.findMany({
        where: { userId: user.id },
        include: {
          account: { select: { name: true, color: true } },
          category: { select: { name: true, color: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 300,
      }),
      db.recurringRule.findMany({
        where: { userId: user.id },
        include: {
          category: { select: { name: true } },
        },
        orderBy: { nextOccurrence: "asc" },
      }),
    ]);

  const accountNameMap = new Map(accounts.map((a) => [a.id, a.name]));

  const serializedTransactions: TransactionRowItem[] = transactions.map(
    (tx) => ({
      id: tx.id,
      type: tx.type,
      status: tx.status,
      amountCents: tx.amountCents,
      dateIso: tx.date.toISOString().slice(0, 10),
      description: tx.description,
      accountId: tx.accountId,
      accountName: tx.account.name,
      accountColor: tx.account.color,
      categoryId: tx.categoryId,
      categoryName: tx.category?.name ?? null,
      categoryColor: tx.category?.color ?? null,
      transferPairId: tx.transferPairId,
      isTransferOut: tx.isTransferOut,
    })
  );

  const serializedRules: RecurringRuleItem[] = recurringRules.map((rule) => ({
    id: rule.id,
    title: rule.title,
    type: rule.type,
    amountCents: rule.amountCents,
    frequency: rule.frequency,
    nextOccurrenceIso: rule.nextOccurrence.toISOString().slice(0, 10),
    isActive: rule.isActive,
    accountId: rule.accountId,
    accountName: accountNameMap.get(rule.accountId) ?? "Compte supprimé",
    categoryName: rule.category?.name ?? null,
  }));

  return (
    <TransactionsManager
      accounts={accounts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        color: a.color,
        balanceCents: a.balanceCents,
      }))}
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        color: c.color,
        isSystem: c.isSystem,
      }))}
      transactions={serializedTransactions}
      recurringRules={serializedRules}
      currency={user.currency}
    />
  );
}