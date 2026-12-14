# KnowledgeBaseChat

Multi-business AI Knowledge Base Chat using Retrieval-Augmented Generation (RAG).

Businesses upload documentation into an isolated knowledge base. Users ask questions in chat and receive AI answers grounded in those documents, with retrieved chunk context as sources.

Portfolio project with PDF ingestion, vector retrieval, LLM answers, Auth0 login, RBAC (owner/admin/member), team invitations, and tenant isolation.

## Problem

Company knowledge is often trapped in PDFs and internal docs. Manual search is slow, and generic chatbots invent answers. KnowledgeBaseChat aims to answer from **each business’s own documents only**.

## Technology stack

| Layer | Choice |
|-------|--------|
| Frontend | Next.js 15 (App Router), React 19, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Auth | Auth0 (session cookie on Next.js; API JWT Bearer to Express) |
| Email | Resend (invitation delivery) |
| Database | Neon PostgreSQL + pgvector |
| Document text | `pdf-parse` (selectable-text PDFs; no OCR) |
| Embeddings / LLM | Google Gemini via `@google/genai` |

Two independent apps (`frontend/`, `backend/`).

## Architecture

```
Browser
  │  Auth0 login → HttpOnly session cookie (Next.js)
  ▼
Next.js frontend
  • Pages, middleware, AuthGuard / RBAC UI
  • getAccessToken() → Authorization: Bearer <JWT>
  • Server BFF (invite accept) uses Axios + Auth0 interceptor
  ▼
Express backend
  • Verify JWT (Auth0 JWKS)
  • Resolve membership / tenant / role
  • Documents, chat, retrieve, users, invitations
  ▼
Neon Postgres + Gemini
```

**Auth split:** cookie = logged into the website; Bearer JWT = authorized to call the API. Express does not use the Auth0 session cookie.

## RAG workflow

| Step | Status |
|------|--------|
| 1. Upload PDF | Implemented (`POST /api/documents/upload`) |
| 2. Extract selectable text | Implemented |
| 3. Split into overlapping chunks | Implemented |
| 4. Create embeddings (`gemini-embedding-001`, 768-dim) | Implemented |
| 5. Store vectors in `document_chunks` | Implemented |
| 6. Retrieve similar chunks | Implemented (`POST /api/retrieve`) |
| 7. LLM answer with citations | Implemented (`POST /api/chat`) |

## Implemented

- Auth0 login / logout and Next.js middleware session protection
- Safe `returnTo` sanitization (blocks open redirects and invite tokens in Auth0 state)
- Bearer access tokens on Express APIs (`fetchJson` in the browser; server Axios interceptor for BFF)
- RBAC: exactly three roles — `owner`, `admin`, `member` (staff = member; UI may say “Member (staff)”)
- One user belongs to **one company only** (DB unique on `business_memberships.user_id`; invite accept returns 409 if already elsewhere)
- Team & Permissions (`/team`): invite, resend, cancel, revoke, reactivate
- Invitation redeem / accept handoff (HttpOnly redeem cookie + BFF)
- Tenant isolation and last-active-owner protection (no business switcher)
- Document upload UI (`/documents`) and AI chat UI (`/chat`)
- Gemini embeddings + grounded chat; Neon + pgvector schema

## Planned

- In-app business switcher (multi-membership UX)
- Durable PDF object storage
- OCR for scanned PDFs (out of scope for v1)
- Production CORS lockdown / rate limiting polish (see Security)

## Project structure

```
KnowledgeBaseChat/
  README.md
  frontend/          # Next.js app, Auth0, Team UI, Playwright e2e
  backend/           # Express API, Auth0 JWT, RAG, Playwright API tests
    migrations/      # 001 schema, 002 auth, 003 redeem sessions, 005 one membership/user
    src/config/env.ts  # Central ENV readers for secrets/keys
```

## Setup

**Prerequisites:** Node.js 20+, Neon project, Google Gemini API key, Auth0 application + API, Resend API key (for invitations).

Apply migrations as needed (`001`–`005`).

```bash
cd frontend && npm install
cp .env.example .env

cd ../backend && npm install
cp .env.example .env
```

### Environment variables

**All secrets and API keys must come from environment variables.** Never hardcode them in source. Never put secrets in `NEXT_PUBLIC_*` (those are exposed to the browser).

Central backend helpers: `backend/src/config/env.ts`.
Frontend helpers: `frontend/lib/env.ts`.

#### Backend (`backend/.env`)

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | Neon Postgres (`sslmode=verify-full`) |
| `GEMINI_API_KEY` | Yes | Embeddings + chat (backend only) |
| `GEMINI_EMBEDDING_MODEL` | No | Default `gemini-embedding-001` |
| `GEMINI_EMBEDDING_DIMENSIONS` | No | Default `768` (must match DB) |
| `GEMINI_CHAT_MODEL` | No | Default `gemini-3.5-flash-lite` |
| `AUTH0_DOMAIN` | Yes | Auth0 tenant domain |
| `AUTH0_AUDIENCE` | Yes | API audience (JWT `aud`) |
| `AUTH0_ISSUER_BASE_URL` | Yes | Issuer URL (trailing slash) |
| `AUTH0_CLAIM_NAMESPACE` | No | Custom claim prefix; defaults to `AUTH0_AUDIENCE` |
| `APP_BASE_URL` | Yes* | Frontend origin (invite links; CORS fallback in dev) |
| `CORS_ORIGINS` | Prod | Comma-separated allowed frontend origins |
| `RESEND_API_KEY` | For invites | Resend API key |
| `RESEND_FROM_EMAIL` | No | From header (dev may use Resend onboarding sender) |
| `PORT` | No | Default `4000` |

\*Required to send invitation emails (`APP_BASE_URL` or `INVITE_APP_BASE_URL`).

#### Frontend (`frontend/.env`)

| Variable | Required | Purpose |
|----------|----------|---------|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | Express base URL (browser-safe) |
| `AUTH0_DOMAIN` | Yes | Auth0 tenant (server-only) |
| `AUTH0_CLIENT_ID` | Yes | Auth0 app client id (server-only) |
| `AUTH0_CLIENT_SECRET` | Yes | Auth0 app secret (server-only) |
| `AUTH0_SECRET` | Yes | Cookie encryption secret (server-only) |
| `AUTH0_AUDIENCE` | Yes | Must match backend `AUTH0_AUDIENCE` |
| `APP_BASE_URL` | Yes | App origin (e.g. `http://localhost:3000`) |
| `AUTH0_COOKIE_SECURE` | No | Override Secure cookie flag |

Never commit `.env`, `.env.local`, or `.env.test.local`. Only `.env.example` files belong in Git.

## Run

```bash
# Frontend — http://localhost:3000
cd frontend && npm run dev

# Backend — http://localhost:4000
cd backend && npm run dev
curl http://localhost:4000/health
```

Protected APIs require `Authorization: Bearer <Auth0 access token>` and an active business membership. Prefer calling through the UI, or attach a valid API token in Postman/curl. Tenant is resolved from membership (`X-Business-Id` / query when the user has multiple memberships) — not from a client-trusted role.

## Testing (Playwright)

Playwright is the only test framework. Backend and frontend tests use a **dedicated Neon branch** (`playwright-tests`), never production `DATABASE_URL`. Gemini is mocked in backend tests; Resend is mocked for invitation tests.

| Suite | Command |
|-------|---------|
| Backend | `cd backend && npm test` |
| Frontend | `cd frontend && npm run test:e2e` |

Setup: `backend/.env.test.local` with `TEST_DATABASE_URL` and allowlisted Neon endpoint. Details: [`backend/tests/README.md`](backend/tests/README.md).

## Security

- Keep secrets in local env files only; read them via `process.env` / `config/env.ts` / `lib/env.ts`.
- Do not commit API keys, database URLs, Auth0 secrets, or customer PDFs.
- Prefer `sslmode=verify-full` in `DATABASE_URL`.
- Playwright refuses the production Neon identity.
- Frontend RBAC is display-only; Express is the authorization authority.
- Invitation tokens are hashed at rest; redeem cookies are HttpOnly.
