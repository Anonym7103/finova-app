# Finova

[Version française](README.fr.md)

> This project is still in development. Some features are not finished yet.

## What it is

Finova is a personal finance app that gathers several bank accounts in one place.

For example, if you have a Revolut account and a BoursoBank account, all your income, expenses and direct debits from both accounts are shown together in the app. Each transaction is sorted into a category (groceries, rent, salary, leisure, etc.), and the app is organised into sections such as accounts, transactions and net worth.

## What it is for

- Seeing all your money in one place instead of opening each bank's app
- Knowing how much you earn and spend each month, across all accounts
- Understanding where your money goes, by category
- Keeping track of recurring payments (rent, salary, subscriptions)
- Following your total net worth, savings and debts included

## How it works

1. You create an account and sign in.
2. You add your bank accounts (current account, savings, Livret A, cash, loan…).
3. You record your transactions: income, expenses, or transfers between your own accounts.
4. The app updates balances, sorts everything by category and shows a monthly summary.

For now, accounts and transactions are entered manually. Automatic bank synchronisation is planned.

## Technical details

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS, Prisma, PostgreSQL
- Amounts are stored in cents to avoid rounding errors.
- Transfers between your own accounts are not counted as income or expenses.

### Run locally

Requirements: Node.js 20+ and a PostgreSQL database.

```bash
git clone https://github.com/Anonym7103/finova-app.git
cd finova-app
npm install
```

Create a `.env` file:

```
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/finova"
AUTH_SECRET="a-random-string-of-at-least-32-characters"
```

Then:

```bash
npx prisma db push
npm run dev
```

The app runs at http://localhost:3000.

## Author

Anonymous
