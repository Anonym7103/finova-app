# Finova

[English version](README.md)

> Ce projet est encore en développement. Certaines fonctionnalités ne sont pas encore terminées.

## Présentation

Finova est une application de gestion de finances personnelles qui regroupe plusieurs comptes bancaires au même endroit.

Par exemple, si vous avez un compte Revolut et un compte BoursoBank, tous les revenus, dépenses et prélèvements des deux comptes s'affichent ensemble dans l'application. Chaque opération est classée dans une catégorie (courses, loyer, salaire, loisirs, etc.), et l'application est organisée en rubriques : comptes, transactions, patrimoine…

## À quoi elle sert

- Voir tout son argent au même endroit, sans ouvrir l'application de chaque banque
- Savoir combien on gagne et combien on dépense chaque mois, tous comptes confondus
- Comprendre où part son argent, catégorie par catégorie
- Suivre les opérations récurrentes (loyer, salaire, abonnements)
- Suivre son patrimoine total, épargne et dettes comprises

## Fonctionnement

1. On crée un compte et on se connecte.
2. On ajoute ses comptes bancaires (compte courant, épargne, Livret A, espèces, crédit…).
3. On enregistre ses opérations : revenus, dépenses ou virements entre ses propres comptes.
4. L'application met à jour les soldes, classe tout par catégorie et affiche un résumé du mois.

Pour l'instant, les comptes et les opérations sont saisis manuellement. La synchronisation automatique avec les banques est prévue.

## Partie technique

- **Stack :** Next.js 16, React 19, TypeScript, Tailwind CSS, Prisma, PostgreSQL
- Les montants sont stockés en centimes pour éviter les erreurs d'arrondi.
- Les virements entre ses propres comptes ne sont pas comptés comme des revenus ou des dépenses.

### Lancer le projet en local

Prérequis : Node.js 20+ et une base de données PostgreSQL.

```bash
git clone https://github.com/Anonym7103/finova-app.git
cd finova-app
npm install
```

Créer un fichier `.env` :

```
DATABASE_URL="postgresql://UTILISATEUR:MOT_DE_PASSE@localhost:5432/finova"
AUTH_SECRET="une-chaine-aleatoire-d-au-moins-32-caracteres"
```

Puis :

```bash
npx prisma db push
npm run dev
```

L'application est accessible sur http://localhost:3000.

## Auteur

Anonymous
