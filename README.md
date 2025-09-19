# HR Odds Drift Tracker (MVP)

This repo is ready for Vercel (site + cron job) and Supabase (Postgres).
Follow these steps:

## 1) Create accounts
- Vercel (hosting + cron)
- Supabase (Postgres)
- Stripe (payments)
- Odds provider (The Odds API or Prop-Odds)

## 2) Database
- In Supabase SQL editor, paste `sql/schema.sql` and then `sql/functions.sql`.

## 3) Environment Variables (Vercel Project Settings → Environment Variables)
Copy `.env.example` keys and fill them.

## 4) Deploy
```
npm install
npm run dev  # local
```
Then connect this repo to Vercel and Deploy. Vercel cron will call `/api/ingest` every 10 minutes.

## 5) Plug your odds vendor
Edit `lib/provider.ts` and implement `fetchTodayHROdds()` per your vendor docs.
