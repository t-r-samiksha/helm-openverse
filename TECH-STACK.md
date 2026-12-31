# Helm tech stack and why we chose it

Last updated: 1 January 2027

Helm turns meeting recordings into tracked tasks and decisions. It is a TypeScript app built on Next.js and Supabase, with Mastra running the AI workflows, Supabase pgvector as its memory and a second AI, on Adaption Labs, checking what the first one produces.

## The stack at a glance

| Layer | Technology | Why we use it |
| --- | --- | --- |
| Web app and API | Next.js 16, React 19, TypeScript | Pages and server routes live in one codebase and one language |
| AI workflows | Mastra | Workflows, agents, evals and human approval steps, all in TypeScript |
| Meeting notes | Adaption Labs, `qwen4-35b-a3b` | Found more of the tasks people listed for real meetings than our Groq model, and reads long meetings |
| Other text, backup notes | Groq, `openai/gpt-oss-120b` | Free, fast, and copies source quotes word for word |
| Transcription | Groq, `whisper-large-v3` | Returns timestamps for each segment of speech |
| Embeddings | Gemini, `gemini-embedding-001` | 3072-dimension vectors that match our pgvector tables |
| Speaker labels | Jitsi speaker events, Gemini audio | Whisper gives the words but not who said them |
| Vector memory | Supabase pgvector | Finds related items by meaning, next to the data they belong to |
| Second opinion | Adaption Labs, `deepseek-v4.1-flash-1017` | Caught every planted mistake in our test, for a small fraction of a credit a meeting |
| Safety checks | Adaption Labs, `glm-5.3-flash` | Stops attacks on the AI and unsafe nudges |
| Free backup | Groq, Qwen and `gpt-oss-20b` | Keeps the checks running if Adaption is down |
| Database, login, live chat | Supabase | Postgres, auth, file storage and realtime updates in one service |
| Meeting rooms | Jitsi | Embeds video calls in the app, so we did not build our own |
| Email and alerts | Resend, Slack and Microsoft Teams | Simple HTTP calls for follow-ups, reminders and reports |
| Hosting | Vercel, Railway | Vercel runs the web app; Railway runs the standalone Mastra backend |

## AI layer

### Mastra: workflows, agents and evals

The web app registers six Mastra workflows: follow-up, risk monitor, reminders, weekly report, strategic insights and pipeline supervisor. It also has two agents and four scorers that measure extraction quality.

The main reason for Mastra is its suspend and resume feature. A follow-up workflow drafts a message, checks it against policy, then pauses until a manager approves it. LibSQL, a small file-based database, stores the workflow state.

Main transcript processing is ordinary sequential code, not an agent choosing its own steps. An earlier model claimed to have called tools when it had not, and fixed code always runs every safety check.

### Groq: text generation and transcription

Groq runs both the language model and Whisper, so one API key covers both. Text generation reached Groq in three steps:

1. **Gemini:** the free tier was too limited, at about 20 requests a day on the model we could use.
2. **Featherless with Qwen3-32B:** worked until the subscription lapsed, and extraction then returned nothing.
3. **Groq with `gpt-oss-120b`:** still used for answers and briefs, because it quotes transcripts accurately. Its free plan refuses meetings longer than about 20 minutes, so meeting notes moved to Qwen on Adaption Labs.

The Vercel AI SDK made these moves cheap. The provider is set in one file, `helm-web/lib/model.ts`.

### Gemini: embeddings and speaker labels

Embeddings stayed on Gemini because its embedding quota is separate from text generation. Changing the embedding model would also mean re-indexing everything.

For calls held in Helm, Jitsi's own speaker events can label who spoke at no cost. For uploaded audio, Gemini listens to the file and assigns the names. If that fails, the transcript is kept without labels.

### Supabase pgvector: long-term memory

Three tables store meeting items, transcript chunks and project documents. They power four features:

- Search by meaning across past meetings
- Answers that cite the meeting they came from
- Links between tasks that depend on each other
- Alerts when a new decision contradicts an older one

Items that fail the trust check are never added to these tables, so they cannot appear in search results.

### Adaption Labs: the second opinion

Language models can invent owners, deadlines or budgets. A different model reads the whole meeting and judges every item, then fixed rules check the quote, owner, deadline and amount.

| Check | When it runs | What happens |
| --- | --- | --- |
| Personal details | First, on our own server | Details are hidden before any AI sees the text |
| Attack on the AI | Before the notes are written | A flagged transcript is rejected |
| Helm Verifier and rules | After the notes are written | Accept, send to the lead with a fix, or quarantine |
| Nudge check | On each follow-up draft | A flagged draft is blocked |

Helm used Enkrypt AI for this at first. We replaced it because our plan allowed only 10 calls a minute, and because it judged one quoted line at a time instead of the whole meeting.

## App, data and integrations

### Next.js, React and TypeScript

Next.js serves the pages and the API routes, so the web app needs no separate server. Mastra is also TypeScript, so the workflows run directly inside those routes.

### Supabase

Meetings, items, owners and approvals are related records, which suits Postgres. Supabase also handles login, stores uploaded documents and pushes new chat messages to the browser, which avoids three more services.

The record and the vector search live in the same database, so an item the lead rejects leaves search at once.

### Workspaces and connected tools

Every row in the database belongs to one workspace. One file, `helm-web/lib/db.ts`, adds that limit to every server call, so a new route cannot forget it. Row-level security applies the same rule to calls from the browser.

Jira, Asana, Linear, Slack and Microsoft Teams are called over plain HTTP, with no extra packages. Their keys are encrypted with AES-256-GCM, and Helm only calls each tool's own web address.

### Interface libraries

| Library | Used for | Why |
| --- | --- | --- |
| Tailwind CSS 4 | Styling | Keeps one theme across all pages |
| lucide-react | Icons | One consistent icon set |
| react-big-calendar, date-fns | Calendar | Ready-made calendar views and date handling |
| dnd-kit | Task board | Drag and drop between columns |
| Jitsi React SDK | Meeting rooms | Embeds the call and reports who is speaking |
| Zod | Data validation | Checks that AI output has the expected shape before it is used |

## Current limits and trade-offs

- **Workflow state on Vercel is temporary.** LibSQL writes to a temporary folder there, so a paused workflow may not survive until approval. The decision is still saved in Supabase and the email still goes out. A hosted LibSQL database would fix this.
- **Audio files are capped at 4.4 MB on the live site.** Vercel limits the size of an upload. A server of your own can take 25 MB, which is Groq's limit.
- **Connected tools are in beta.**
- **Helm depends on several outside services.** Temporary errors can be retried, but an outage or used-up quota still stops the affected feature.
- **The standalone Mastra backend is separate.** The web app does not call it; it shows the agents and tools in Mastra's own interface.
