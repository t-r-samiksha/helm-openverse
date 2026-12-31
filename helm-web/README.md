# Helm web app

The Next.js app: every page, API route and AI workflow. See the [main README](../README.md) for what Helm does and how it works.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev                  # http://localhost:3000
```

Set up the database once in the Supabase SQL Editor. Run these in order:

1. [`supabase/schema.sql`](supabase/schema.sql): the main tables
2. [`supabase/pgvector.sql`](supabase/pgvector.sql): search by meaning
3. [`supabase/integrations.sql`](supabase/integrations.sql): connected tools
4. [`supabase/security.sql`](supabase/security.sql): who may read and change what
5. [`supabase/workspaces.sql`](supabase/workspaces.sql): separate workspaces and the sample one

## Test

```bash
npm test
```
