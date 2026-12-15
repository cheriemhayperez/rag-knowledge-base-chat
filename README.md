# KnowledgeBaseChat

Multi-business AI Knowledge Base Chat using Retrieval-Augmented Generation (RAG).

Each business uploads PDFs into its own knowledge base. Members ask questions in chat and get answers grounded in those documents, with retrieved chunks as sources.

Portfolio project: PDF ingestion, vector retrieval, LLM answers, Auth0 login, self-serve owner onboarding, RBAC (`owner` / `admin` / `member`), team invitations, and tenant isolation.

## Problem

Company knowledge is often trapped in PDFs. Manual search is slow, and generic chatbots invent answers. KnowledgeBaseChat answers from **each business’s own documents only**.

## Technology stack

| Layer | Choice |
|-------|--------|
| Frontend | Next.js 15 (App Router), React 19, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Auth | Auth0 Universal Login (Next.js session cookie) + API access token (JWT Bearer to Express) |
| Email | Resend (invitation delivery) |
| Database | Neon PostgreSQL + pgvector |
| Document text | `pdf-parse` (selectable-text PDFs; no OCR) |
| Embeddings / LLM | Google Gemini via `@google/genai` |

Two apps: `frontend/` and `backend/`.

## Architecture

```
Browser
  │  Auth0 Universal Login → HttpOnly session cookie (Next.js)
  ▼
Next.js frontend
  • Middleware, after-login, AppAccessGate, AuthGuard
  • Onboarding (`/onboarding`), documents, chat, team
  • Browser APIs: Authorization: Bearer <access token>
  • Server BFF (invite accept) uses Axios + Auth0 interceptor
  ▼
Express backend
  • Verify JWT (RS256, audience, issuer / JWKS)
  • POST /auth/check-login-access (Auth0 Action, shared secret)
  • JWT-only: GET /api/me, POST /api/businesses
  • Membership + tenant: documents, retrieve, chat, team users
  ▼
Neon Postgres + Gemini
```

**Auth split:** the session cookie means the user is signed into the website. Express never reads that cookie. API calls need an Auth0 **access token** (`aud` = `AUTH0_AUDIENCE`). Tenant is the user’s **sole active membership** in the database — not a client-supplied business id.

## Auth0 and JWT

1. The Next.js Auth0 SDK starts Universal Login (`/auth/login`) with `audience` = `AUTH0_AUDIENCE` and scopes `openid profile email offline_access`.
2. After callback, `/auth/after-login` calls `GET /api/me` (except invite return paths) and routes to `/documents`, `/onboarding`, or logout.
3. Express verifies access tokens with `express-oauth2-jwt-bearer`: **RS256**, `audience` = `AUTH0_AUDIENCE`, `issuerBaseURL` = `AUTH0_ISSUER_BASE_URL` (JWKS from that issuer). Missing/invalid token → 401.

### Post-Login Action (login gate)

Repo source: `backend/docs/auth0-post-login-membership-action.js`. Install it in the Auth0 Dashboard (Login flow). It is **not** applied by this repository.

The Action:

- Sets **namespaced access-token claims** (namespace hardcoded as `https://knowledgebasechat-api`):
  - `https://knowledgebasechat-api/email`
  - `https://knowledgebasechat-api/email_verified`
  - `https://knowledgebasechat-api/connection`
- `POST`s `https://{backend}/auth/check-login-access` with header `X-Action-Secret` (not a JSON body secret) and `{ sub, email }`.

`POST /auth/check-login-access` uses backend `AUTH0_ACTION_SECRET`. Allow reasons:

| Reason | Meaning |
|--------|---------|
| `active_membership` | User has an active membership |
| `pending_invitation` | No membership; pending invite matches email |
| `can_create_business` | No membership / invite; may authenticate and create a business |

Deny: disabled user, revoked-only membership, missing `sub`, or check unavailable. Missing `AUTH0_ACTION_SECRET` → 503 (fail closed). Auth0 must call a **public HTTPS** backend URL; `localhost` is not reachable from Auth0.

Backend claim readers use `AUTH0_CLAIM_NAMESPACE` if set, otherwise `AUTH0_AUDIENCE` (trailing slashes stripped). Live values must match the Action namespace (`https://knowledgebasechat-api`).

### JWT-only vs membership-protected APIs

| Route | Auth | Membership required? |
|-------|------|----------------------|
| `GET /health` | None | No |
| `POST /auth/check-login-access` | Shared Action secret | No |
| `POST /api/invitations/redeem/start` | None (raw invite token) | No |
| `GET /api/me` | JWT | No. Unknown user → 403 `User is not provisioned`. Revoked (had a membership, none active) → 403 `Membership was revoked`. Otherwise 200 with memberships (possibly empty). |
| `POST /api/businesses` | JWT | No. Creates the business and makes this Auth0 user the **owner**. |
| `POST /api/invitations/accept` | JWT | No existing membership required. Google identity from **namespaced** claims must match the invite. |
| `GET/POST /api/documents`, `/api/retrieve`, `/api/chat`, `/api/users/*` | JWT **and** active membership (`requireAuth` → `resolveTenant`) | Yes. Tenant = that membership’s `businessId`. |

Optional `X-Business-Id` / `businessId` query or JSON is only a **mismatch check**. With one membership per user it must match that business or the API returns 403. It does **not** select another tenant.

## Onboarding and `POST /api/businesses`

New Auth0 users (login-access `can_create_business`) land on `/onboarding`.

The form asks for:

- Business name (required). The UI generates the `slug` from the name; the user does not type a slug.
- The form also requires industry, team size, and use case. Those answers are **not stored** — the API only accepts `name` and `slug`.

`POST /api/businesses`:

- Requires a valid JWT (`sub`). Body: `{ name, slug }`. Client cannot set role or `sub`.
- `provisionBusinessWithOwner` always inserts membership role `owner`.
- Email on the user row comes from namespaced email, else standard OIDC `email`.
- 409 if the slug is taken or the user already has a membership (including revoked).
- Disabled users cannot provision (403).

## Membership and invitations

- Roles: `owner`, `admin`, `member` (the invite UI may label member as “Member (staff)”). Invitations may grant **admin** or **member** only (never owner).
- One membership row per user (`migrations/005_one_membership_per_user.sql` unique on `user_id`). A second company is 409.
- Last active owner cannot be revoked.
- `/team`: owners and admins invite, resend, cancel, revoke, and reactivate. Members cannot open Team.
- Invite flow: email link → `/invite/redeem` → redeem session cookie → Google login (`connection=google-oauth2`) → `/invite/complete` → `POST /api/invitations/accept`.
- Accept requires namespaced claims: `connection === google-oauth2`, `email_verified === true`, and namespaced email matching the invitation. Standard OIDC `email` is **not** enough for accept.
- Tokens are hashed at rest. Redeem cookies are HttpOnly.

## RAG workflow

| Step | Status |
|------|--------|
| 1. Upload PDF | Implemented (`POST /api/documents/upload`; MIME `application/pdf`, `.pdf` name, `%PDF-` magic) |
| 2. Extract selectable text | Implemented |
| 3. Split into overlapping chunks | Implemented |
| 4. Create embeddings (`gemini-embedding-001`, 768-dim) | Implemented |
| 5. Store vectors in `document_chunks` | Implemented |
| 6. Retrieve similar chunks | Implemented (`POST /api/retrieve`) |
| 7. LLM answer with citations | Implemented (`POST /api/chat`) |

## Database migrations

Apply in order. There is **no** `004`.

| File | Purpose |
|------|---------|
| `backend/migrations/001_initial_schema.sql` | `businesses`, `documents`, `document_chunks`, pgvector |
| `backend/migrations/002_auth_users_memberships.sql` | `users`, `business_memberships`, `invitations` |
| `backend/migrations/003_invitation_redeem_sessions.sql` | Redeem sessions for invite accept |
| `backend/migrations/005_one_membership_per_user.sql` | Unique `business_memberships.user_id` |

## Project structure

```
KnowledgeBaseChat/
  README.md
  frontend/          # Next.js, Auth0, onboarding, team, Playwright
  backend/           # Express, JWT, RAG, Playwright
    migrations/      # 001, 002, 003, 005
    docs/            # Auth0 Post-Login Action source
    src/config/env.ts
```

## Setup

**Prerequisites:** Node.js 20+, Neon Postgres, Google Gemini API key, Auth0 application + API, Resend API key (for invitation email).

```bash
cd frontend && npm install
cp .env.example .env

cd ../backend && npm install
cp .env.example .env
```

Fill `.env` from `.env.example`. Apply migrations `001`, `002`, `003`, `005` on the database in `DATABASE_URL`.

### Environment variables

Secrets come from environment variables only. Never put secrets in `NEXT_PUBLIC_*`.

#### Backend (`backend/.env`)

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | Neon Postgres (`sslmode=verify-full`) |
| `GEMINI_API_KEY` | Yes | Embeddings + chat (backend only) |
| `GEMINI_EMBEDDING_MODEL` | No | Default `gemini-embedding-001` |
| `GEMINI_EMBEDDING_DIMENSIONS` | No | Default `768` (must match DB) |
| `GEMINI_CHAT_MODEL` | No | Default `gemini-3.5-flash-lite` |
| `AUTH0_DOMAIN` | Yes | Auth0 tenant host |
| `AUTH0_AUDIENCE` | Yes | API identifier / JWT `aud` (example: `https://knowledgebasechat-api`) |
| `AUTH0_ISSUER_BASE_URL` | Yes | Issuer URL with trailing slash (JWKS) |
| `AUTH0_CLAIM_NAMESPACE` | No | Namespaced claim prefix; defaults to `AUTH0_AUDIENCE`. Live Action uses `https://knowledgebasechat-api`. |
| `AUTH0_ACTION_SECRET` | For login Action | Shared secret with Dashboard Action secret `ACTION_SECRET`. Header-only on `/auth/check-login-access`. |
| `APP_BASE_URL` | Yes* | Frontend origin (invite links; CORS fallback in dev) |
| `CORS_ORIGINS` | Production | Comma-separated frontend origins |
| `RESEND_API_KEY` | For invites | Resend API key |
| `RESEND_FROM_EMAIL` | No | From header (dev may use Resend onboarding sender) |
| `PORT` | No | Default `4000` |

\*Required to send invitation emails (`APP_BASE_URL` or `INVITE_APP_BASE_URL`).

#### Frontend (`frontend/.env`)

| Variable | Required | Purpose |
|----------|----------|---------|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | Express origin (browser-safe; not a secret) |
| `AUTH0_DOMAIN` | Yes | Same tenant as backend (server-only) |
| `AUTH0_CLIENT_ID` | Yes | Auth0 Regular Web App (server-only) |
| `AUTH0_CLIENT_SECRET` | Yes | Auth0 app secret (server-only) |
| `AUTH0_SECRET` | Yes | Session cookie encryption (server-only) |
| `AUTH0_AUDIENCE` | Yes | Must match backend `AUTH0_AUDIENCE` |
| `APP_BASE_URL` | Yes | App origin, e.g. `http://localhost:3000` |
| `AUTH0_COOKIE_SECURE` | No | Override Secure cookie flag |

Auth0 application URLs (Dashboard): callback `{APP_BASE_URL}/auth/callback`, logout `{APP_BASE_URL}/` (exact path, no query).

Never commit `.env`, `.env.local`, or `.env.test.local`. Only `.env.example` files belong in Git.

## Run

```bash
# Frontend — http://localhost:3000
cd frontend && npm run dev

# Backend — http://localhost:4000
cd backend && npm run dev
curl http://localhost:4000/health
```

Use the UI for a normal session. For API tools, send `Authorization: Bearer <Auth0 access token>`. Documents/chat/team also need an **active membership**. `GET /api/me` and `POST /api/businesses` need only a valid JWT.

## Testing (Playwright)

Playwright is the only test framework.

- Backend: `cd backend && npm test` (unit, service, API). Gemini and Resend are mocked.
- Frontend: `cd frontend && npm run test:e2e` (starts a test API server + Next.js).
- Typecheck: `cd backend && npx tsc -p tsconfig.json --noEmit` and `cd frontend && npx tsc --noEmit`.

Tests use a **dedicated Neon branch** via `TEST_DATABASE_URL` in `backend/.env.test.local`, never production `DATABASE_URL`. Playwright checks the endpoint allowlist and refuses the production identity. See [`backend/tests/README.md`](backend/tests/README.md).

One frontend spec (`tests/e2e/chat-workflow.spec.ts`) is skipped by `describe.skip`; other chat e2e specs run.

## Security

- Keep secrets in local env files; read them through `config/env.ts` / `lib/env.ts`.
- Do not commit API keys, database URLs, Auth0 secrets, Action secrets, or customer PDFs.
- Prefer `sslmode=verify-full` in `DATABASE_URL`.
- Frontend RBAC is display-only; Express is the authorization authority.
- Invitation tokens are hashed at rest; redeem cookies are HttpOnly.
- Team list APIs return `lastEmailError` as `delivery_failed` or `null`, not raw provider text.
- Live Auth0 (deployed Action, public `MEMBERSHIP_CHECK_URL`, production JWKS, real Google invite) is **not** proven by Playwright.

## Not implemented

- Multiple companies per user, or an in-app business switcher.
- Using `X-Business-Id` as the tenant source of truth.
- OCR / scanned PDFs; durable object storage for PDF bytes.
- Persisting onboarding industry / team size / use case.
- Rate limiting on signup or invite redeem.
