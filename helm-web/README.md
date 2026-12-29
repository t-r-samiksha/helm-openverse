# Helm web app

The Next.js app: every page, API route and AI workflow. See the [main README](../README.md) for what Helm does and how it works.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev                  # http://localhost:3000
```

Set up the database once in the Supabase SQL Editor with [`supabase/pgvector.sql`](supabase/pgvector.sql) and [`supabase/integrations.sql`](supabase/integrations.sql). Then, after the app is deployed, run [`supabase/security.sql`](supabase/security.sql) to lock down access.

## Test

```bash
npm test
```
