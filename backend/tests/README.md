# KnowledgeBaseChat Playwright tests

Playwright is the only test runner (no Vitest/Jest). Backend specs cover unit, service, and API layers against a **dedicated Neon test branch**. Frontend E2E covers document upload and chat UI (chat API mocked in the browser suite).

Gemini is mocked. Integration tests use the dedicated Neon `playwright-tests` branch only.

## Backend layout

```text
backend/tests/
├── api/           # Playwright API tests
├── service/       # Service integration tests (real Neon test branch)
├── unit/          # Unit tests
├── fixtures/      # constants + test-fixtures
├── helpers/       # db, db-identity, env, http, pdf, server
├── mocks/         # Gemini ESM mock
├── global-setup.ts
└── README.md
```

## Neon test database (required)

### Branch

- Project: `KnowledgeBaseChat` (`floral-pine-55195071`)
- Test branch: `playwright-tests` (endpoint `ep-falling-cherry-a136qx2r`)
- Production branch: `production` (endpoint `ep-restless-paper-a16qam21`) — **never** used by Playwright

Create or refresh the branch (example):

```bash
npx neonctl@2 branches create \
  --project-id floral-pine-55195071 \
  --org-id org-empty-fire-85985034 \
  --name playwright-tests \
  --parent production

npx neonctl@2 connection-string playwright-tests \
  --project-id floral-pine-55195071 \
  --org-id org-empty-fire-85985034 \
  --pooled
```

### Local env

Copy `backend/.env.test.example` → `backend/.env.test.local` and set:

- `TEST_DATABASE_URL` — pooled connection string for `playwright-tests` (prefer `sslmode=verify-full`)
- `TEST_NEON_ENDPOINT_ALLOWLIST` — must include `ep-falling-cherry-a136qx2r`

Playwright normalizes the test URL to `sslmode=verify-full` so node-pg keeps full certificate verification without the require→verify-full deprecation warning.

`.env.test.local` is gitignored.

### Safety checks

Before any truncate/migrate/seed, Playwright verifies:

1. `TEST_DATABASE_URL` is a Neon host
2. Its endpoint id is in `TEST_NEON_ENDPOINT_ALLOWLIST`
3. Its identity does **not** match `DATABASE_URL` from `backend/.env` (production/dev)

Blanket `neon.tech` access is not enough — production Neon is blocked by identity mismatch + allowlist.

### Schema and seed

`backend/tests/global-setup.ts`:

1. Applies allowlist/production identity checks
2. Connects to the test branch (fails clearly if unreachable)
3. Ensures `vector` + schema (`migrations/001_initial_schema.sql` if missing)
4. Seeds `TEST_BUSINESS_A` / `TEST_BUSINESS_B`
5. Truncates `documents` / `document_chunks` (keeps businesses)

Each test also truncates document tables via fixtures.

## Gemini mock

Backend tests load `tests/mocks/register.mjs` so `@google/genai` never hits the live API.

## Backend commands

```bash
cd backend
npm test
npm run test:ui
npx tsc -p tsconfig.json --noEmit
npm run build
```

## Frontend E2E commands

```text
frontend/tests/
├── e2e/
├── fixtures/
├── pages/
└── global-setup.ts
```

```bash
cd frontend
npx playwright install chromium   # once
npm run test:e2e
npm run test:e2e:ui
```

Chat UI coverage lives in `frontend/tests/e2e/chat.spec.ts` with mocked `/api/chat`. The full-stack `chat-workflow.spec.ts` remains skipped (optional future live Neon smoke). Skipped ≠ passing.

## Notes

- `workers: 1` — shared DB truncation between tests
- Live Gemini is not called
- Production Neon is isolated by allowlist + identity checks

## References

- [Playwright documentation](https://playwright.dev/docs/intro)
- [API testing](https://playwright.dev/docs/api-testing)
- [Test fixtures](https://playwright.dev/docs/test-fixtures)
- [Page object models](https://playwright.dev/docs/pom)
- [Configuration / webServer](https://playwright.dev/docs/test-webserver)
- [Global setup](https://playwright.dev/docs/test-global-setup-teardown)
- [Next.js — Playwright](https://nextjs.org/docs/app/guides/testing/playwright)
- Project test guide: this file (`backend/tests/README.md`)
