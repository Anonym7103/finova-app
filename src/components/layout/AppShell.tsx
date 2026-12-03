"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/(auth)/actions";
import {
  LayoutDashboard,
  Landmark,
  ArrowLeftRight,
  PieChart,
  Repeat,
  PiggyBank,
  CalendarDays,
  Wallet,
  BarChart3,
  FlaskConical,
  Settings,
  Bell,
  LogOut,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";

interface AppShellProps {
  user: {
    name: string | null;
    email: string;
    currency: string;
  };
  unreadNotificationsCount: number;
  children: React.ReactNode;
}

const NAVIGATION_GROUPS = [
  {
    title: "Pilotage Quotidien",
    items: [
      { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard },
      { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
      { label: "Calendrier financier", href: "/calendar", icon: CalendarDays },
    ],
  },
  {
    title: "Maîtrise du Budget",
    items: [
      { label: "Budgets mensuels", href: "/budgets", icon: PieChart },
      { label: "Abonnements personnels", href: "/subscriptions", icon: Repeat },
    ],
  },
  {
    title: "Patrimoine & Projections",
    items: [
      { label: "Comptes bancaires", href: "/accounts", icon: Landmark },
      { label: "Épargne & Livret A", href: "/savings", icon: PiggyBank },
      { label: "Patrimoine global", href: "/net-worth", icon: Wallet },
      { label: "Statistiques", href: "/analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Simulation & Compte",
    items: [
      {
        label: "Mode Démo (Fictif)",
        href: "/simulator",
        icon: FlaskConical,
        isDemoBadge: true,
      },
      { label: "Paramètres & Profil", href: "/settings", icon: Settings },
    ],
  },
];

export function AppShell({
  user,
  unreadNotificationsCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDemoMode = pathname.startsWith("/simulator");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 bg-slate-900/70 border-r border-slate-800/80 shrink-0">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-800/80">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="font-bold text-white tracking-tight text-base">
              Finova
            </span>
            <span className="block text-[11px] text-slate-400">
              Gestion & Patrimoine
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          {NAVIGATION_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                          isActive
                            ? item.isDemoBadge
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4 shrink-0" />
                          {item.label}
                        </span>
                        {item.isDemoBadge && (
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                            Bac à sable
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="truncate">
              <p className="text-sm font-medium text-white truncate">
                {user.name || "Utilisateur"}
              </p>
              <p className="text-xs text-slate-400 truncate">{user.email}</p>
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                title="Se déconnecter"
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Contenu Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Bandeau d'avertissement si Mode Démo actif */}
        {isDemoMode && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-xs font-medium text-amber-300">
            MODE DÉMO ACTIF — Vous manipulez uniquement de l&apos;argent fictif. Aucune donnée réelle n&apos;est impactée.
          </div>
        )}

        {/* Topbar */}
        <header className="h-16 bg-slate-900/50 backdrop-blur border-b border-slate-800/80 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isDemoMode ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              <span className="text-xs font-medium text-slate-300">
                {isDemoMode
                  ? "Simulateur d'argent fictif"
                  : "Environnement Financier Réel"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={isDemoMode ? "/dashboard" : "/simulator"}
              className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                isDemoMode
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
              }`}
            >
              {isDemoMode
                ? "Retour aux finances réelles"
                : "Ouvrir le Mode Démo fictif"}
            </Link>

            <Link
              href="/settings"
              className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </Link>
          </div>
        </header>

        {/* Menu Mobile */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-slate-900 border-b border-slate-800 px-4 py-4 space-y-4">
            {NAVIGATION_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                  {group.title}
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800"
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Zone de page */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}