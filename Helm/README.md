# Helm agent backend

A standalone [Mastra](https://mastra.ai) version of Helm's agents, tools and workflows, for trying them in Mastra Studio. The website does not need it: the live app runs its own copy inside [`helm-web`](../helm-web). See the [main README](../README.md) for what Helm does.

## Run it locally

Needs Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env   # then fill in the keys
npm run dev            # Mastra Studio at http://localhost:4111
```

## What's inside

- `src/mastra/agents`: supervisor, extraction, ask and brief agents
- `src/mastra/tools`: dependency finder, memory search and write, safety check, personal-data remover
- `src/mastra/workflows`: risk monitor, follow-up with human approval, reminders, weekly report, strategic insight
- `src/mastra/scorers`: scores for extracted items
- `evals`: sample transcripts and the extraction check
