import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  AccountsManager,
  type AccountSummaryItem,
} from "@/components/accounts/AccountsManager";

export default async function AccountsPage() {
  const user = await requireUser();

  const accounts = await db.financialAccount.findMany({
    where: { userId: user.id, isArchived: false },
    include: {
      bankConnection: {
        select: { institutionName: true },
      },
      _count: {
        select: { transactions: true },
      },
    },
    orderBy: [{ type: "asc" }, { createdAt: "asc" }],
  });

  const serializedAccounts: AccountSummaryItem[] = accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    type: acc.type,
    balanceCents: acc.balanceCents,
    interestRateBps: acc.interestRateBps,
    capLimitCents: acc.capLimitCents,
    color: acc.color,
    includeInNetWorth: acc.includeInNetWorth,
    currency: acc.currency,
    transactionsCount: acc._count.transactions,
    bankConnectionName: acc.bankConnection?.institutionName ?? null,
  }));

  return <AccountsManager accounts={serializedAccounts} currency={user.currency} />;
}