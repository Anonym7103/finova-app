"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { TransactionType } from "@prisma/client";

const registerSchema = z.object({
  name: z
    .string()
    .min(2, "Le nom doit contenir au moins 2 caractères.")
    .max(60),
  email: z.string().email("Adresse e-mail invalide."),
  password: z
    .string()
    .min(8, "Le mot de passe doit contenir au moins 8 caractères."),
});

const loginSchema = z.object({
  email: z.string().email("Adresse e-mail invalide."),
  password: z.string().min(1, "Veuillez saisir votre mot de passe."),
});

const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
}> = [
  // Revenus
  { name: "Salaire", type: "INCOME", icon: "Briefcase", color: "#10b981" },
  { name: "Primes", type: "INCOME", icon: "Award", color: "#059669" },
  { name: "Remboursements", type: "INCOME", icon: "RotateCcw", color: "#34d399" },
  { name: "Revenus complémentaires", type: "INCOME", icon: "TrendingUp", color: "#6ee7b7" },
  // Dépenses
  { name: "Loyer & Charges", type: "EXPENSE", icon: "Home", color: "#6366f1" },
  { name: "Courses", type: "EXPENSE", icon: "ShoppingCart", color: "#f59e0b" },
  { name: "Restaurants", type: "EXPENSE", icon: "Utensils", color: "#ec4899" },
  { name: "Transports", type: "EXPENSE", icon: "Car", color: "#3b82f6" },
  { name: "Factures & Abonnements", type: "EXPENSE", icon: "FileText", color: "#8b5cf6" },
  { name: "Shopping & Achats", type: "EXPENSE", icon: "ShoppingBag", color: "#d946ef" },
  { name: "Loisirs & Sport", type: "EXPENSE", icon: "Gamepad2", color: "#14b8a6" },
  { name: "Santé", type: "EXPENSE", icon: "HeartPulse", color: "#ef4444" },
];

export type AuthActionState = {
  error?: string;
};

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existingUser = await db.user.findUnique({ where: { email } });

  if (existingUser) {
    return { error: "Un compte existe déjà avec cette adresse e-mail." };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  const user = await db.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        name: parsed.data.name.trim(),
        email,
        passwordHash,
      },
    });

    // 1. Formule SaaS par défaut (Rubrique 14)
    await tx.platformSubscription.create({
      data: {
        userId: newUser.id,
        planTier: "FREE",
        status: "ACTIVE",
      },
    });

    // 2. Catégories par défaut (Rubrique 4)
    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((cat) => ({
        userId: newUser.id,
        name: cat.name,
        type: cat.type,
        icon: cat.icon,
        color: cat.color,
        isSystem: true,
      })),
    });

    // 3. Espace Mode Démo isolé par défaut avec 1 000 € fictifs (Rubrique 8)
    await tx.demoSimulation.create({
      data: {
        userId: newUser.id,
        name: "Simulation Budget Personnel",
        initialBalanceCents: 100000,
        currentBalanceCents: 100000,
      },
    });

    // 4. Journal de sécurité (Rubrique 16)
    await tx.auditLog.create({
      data: {
        userId: newUser.id,
        action: "USER_REGISTERED",
        entityType: "User",
        entityId: newUser.id,
      },
    });

    return newUser;
  });

  await createSession({ userId: user.id, email: user.email });
  redirect("/dashboard");
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = await db.user.findUnique({ where: { email } });

  if (!user) {
    return { error: "Identifiants incorrects." };
  }

  const isValid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!isValid) {
    return { error: "Identifiants incorrects." };
  }

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
    },
  });

  await createSession({ userId: user.id, email: user.email });
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}