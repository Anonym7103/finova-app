import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AppShell } from "@/components/layout/AppShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  const unreadNotificationsCount = await db.notification.count({
    where: {
      userId: user.id,
      isRead: false,
    },
  });

  return (
    <AppShell
      user={{
        name: user.name,
        email: user.email,
        currency: user.currency,
      }}
      unreadNotificationsCount={unreadNotificationsCount}
    >
      {children}
    </AppShell>
  );
}