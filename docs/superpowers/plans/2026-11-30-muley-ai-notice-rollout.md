# Muley AI notice, OTA, tour and rollout — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nobody can ask Muley anything before accepting an AI notice (enforced by the server), the app gets today's Muley work over the air, teachers and admins get a web tour, then Muley goes on at Al Haadi (teachers + admins, changes on) and PLAYGROUND.

**Architecture:** A per-person, per-view, versioned acceptance row on the backend; `requireNotice` middleware on every Muley route that sends data to OpenAI; `GET /assistant/settings` reports `notice` and hides Muley from clients that don't send `X-Muley-Client: 2`. Web and app show the notice in the panel/sheet from a shared `lib/muley/notice.ts`. The tour is a web feature tour gated on a new `muley` tour condition.

**Tech Stack:** Express + pg (jest unit/integration), Next.js + zustand (vitest), Expo RN (vitest + jest), Supabase MCP for the prod migration and settings rows, `npm run ota` (EAS update).

**Spec:** `schoolmule/docs/superpowers/specs/2026-11-30-muley-store-compliance-design.md`

## Global Constraints

- No Report button anywhere.
- Header name `X-Muley-Client`, value `2`; without it `settings` answers `enabled: false` with `reason: 'CLIENT_TOO_OLD'`.
- Views for the notice: `STAFF` (ADMIN, TEACHER) and `PARENT`. Versions: `{ STAFF: 1, PARENT: 1 }`, same constants in backend and `lib/muley/notice.ts`.
- Refusal: 403 `{ code: 'NOTICE_REQUIRED' }` on `POST /assistant/turns`, `/transcribe`, `/attachments`.
- Copy: the spec's notice text verbatim; brand "SchoolMule".
- Migrations reach prod (Supabase MCP `apply_migration`) before the backend that reads them is pushed.
- OTA only when `package.json`, lockfile, `app.json` (except build numbers), `plugins/`, `eas.json`, `patches/` equal commit `6a06a27`.
- Nothing is tested by signing in as a real Al Haadi user.

## Review Focus

1. CORS: a browser sends `X-Muley-Client` on `GET /assistant/settings`; if the header isn't in `allowedHeaders`, every settings call fails and Muley disappears for everyone. (Task 1 test: OPTIONS preflight allows it.)
2. Dual-role staff who are also parents: accepting as staff must not count for the parent view. (Task 1 test.)
3. Accepting on the web counts in the app and vice versa (one server record). (Task 1 test: settings reflects acceptance from any client.)
4. An old client that posts `{ version: 0 }` or the parent version as staff is refused 409. (Task 1 test.)
5. The panel restored after a reload while the notice isn't accepted shows the notice, not the composer or an old conversation's send box. (Task 2 store test.)

---

### Task 1: Backend notice gate

**Files:**
- Create: `schoolmule-backend/database/migrations/assistant_notice_migration.sql`
- Create: `schoolmule-backend/services/assistant/notice.js`
- Create: `schoolmule-backend/middleware/requireNotice.js`
- Modify: `controllers/assistant.controller.js` (`getSettings`, new `acceptNotice`), `routes/assistant.routes.js`, `server.js` (CORS `allowedHeaders` + `'X-Muley-Client'`), `queries/user.queries.js` (`eraseSteps` += delete acceptances)
- Modify: `__tests__/integration/setup/seed.sql` (table), `setupTestDB.js` (truncate list)
- Test: `__tests__/integration/routes/assistant.notice.test.js`; update other `assistant.*.test.js` helpers to accept the notice and send the header.

**Interfaces:**
- Produces: table `assistant_notice_acceptances (user_id uuid references users(user_id) on delete cascade, view text check (view in ('STAFF','PARENT')), notice_version int, accepted_at timestamptz default now(), primary key (user_id, view, notice_version))`.
- `notice.js`: `NOTICE_VERSIONS = { STAFF: 1, PARENT: 1 }`; `noticeView(view) -> 'STAFF'|'PARENT'`; `accepted(userId, view) -> Promise<boolean>` (current version); `accept(userId, view, version) -> Promise<void>` (throws `{ code: 'NOTICE_OUTDATED' }` if version ≠ current).
- `GET /api/assistant/settings` data adds `notice: { version: number, accepted: boolean }`; without header → `{ enabled: false, reason: 'CLIENT_TOO_OLD' }`.
- `POST /api/assistant/notice { version }` → 200 `{ notice: { version, accepted: true } }`; 409 `NOTICE_OUTDATED`; behind `requireAssistant`.

- [ ] Write `assistant.notice.test.js`: settings without header → `enabled:false, reason:'CLIENT_TOO_OLD'`; with header → `notice: { version: 1, accepted: false }`; turns/transcribe/attachments → 403 `NOTICE_REQUIRED`; POST notice `{version:1}` → accepted, then turns streams; `{version:0}` → 409; staff acceptance doesn't satisfy the parent view (a dual-role account or a parent user); OPTIONS preflight with `Access-Control-Request-Headers: x-muley-client` from the CORS origin → header allowed; erase removes acceptances.
- [ ] Run it: fails (no table/routes).
- [ ] Migration + seed.sql + truncate list; `notice.js`; `requireNotice` (after `requireAssistant`, 403 `NOTICE_REQUIRED`, 503 on DB error); controller + routes; CORS; eraseSteps.
- [ ] Update the existing Muley integration helpers (`turn()` etc.) to send `X-Muley-Client: 2` and accept the notice in `beforeEach`.
- [ ] Run all `assistant*` integration tests + Muley unit tests: green.
- [ ] Apply the migration to prod (Supabase MCP `apply_migration`, name `assistant_notice`), then commit + push backend; check `railway service status` = SUCCESS.

### Task 2: Web notice

**Files:**
- Create: `schoolmule/src/lib/muley/notice.ts` (versions, `noticeText(view)` → `{ title, intro, points: string[], privacyHref: '/privacy' }`, staff and parent copy from the spec)
- Modify: `src/services/muleyService.ts` (header `X-Muley-Client: '2'` on settings, turns, attachments, transcribe; `acceptNotice(version)`), `src/lib/muley/visibility.ts` (`MuleyConfig` ready gains `notice?: { version: number; accepted: boolean }`), `src/store/useMuleyStore.ts` (`loadConfig` keeps `notice`; `acceptNotice(): Promise<void>` posts the shown version and marks accepted; `send` refuses while not accepted), `src/components/muley/MuleyPanel.tsx` (notice block replaces starters/thread and hides the composer; `data-tour` targets below), `MuleyHost.tsx` (`data-tour="muley.launcher"`), new `src/components/muley/MuleyNotice.tsx`.
- Test: `src/lib/muley/muley.test.ts`, `src/store/useMuleyStore.test.ts`.

**Interfaces:**
- Produces data-tour targets: `muley.launcher`, `muley.notice`, `muley.notice.continue`, `muley.starters`, `muley.answer` (the newest assistant message), `muley.footer` (the line under the composer), `muley.history`.
- Store: `acceptNotice(): Promise<void>`; `config.notice`.

- [ ] Tests: `noticeText('STAFF')` contains "Muley uses OpenAI to answer" and the Save line, `noticeText('PARENT')` has no Save line; store: `send` does nothing while `config.notice.accepted === false`; `acceptNotice` posts `{ version: 1 }` and flips `accepted`; a 409 reloads settings; `loadConfig` keeps `notice`.
- [ ] Implement; vitest, tsc, eslint green.

### Task 3: App notice + "Try asking"

**Files:**
- Copy (web → app): `src/lib/muley/notice.ts`, `visibility.ts`, `muley.test.ts`, `src/store/useMuleyStore.ts` (+ test; keep the `sessionStore` patch), `src/services/muleyService.ts` (keep its platform patches: `fetchToFile`/upload/stream adaptations).
- Modify: `src/components/muley/MuleyHost.tsx` (notice view with Not now / Continue / Privacy policy; after acceptance the starters' heading reads "Try asking").
- Test: `test/screens/muley.test.tsx` (notice shown first; Continue posts and shows "Try asking"; composer hidden until then).
- Modify: `STATUS.md` (sync row, backend parity, next steps: app tour for `muley-staff` waits on `feature/guided-tours`).

- [ ] Screen test first, see it fail; implement; tsc, vitest, jest green.
- [ ] Commit + push web (Task 2) then app (Task 3).

### Task 4: Over-the-air update

- [ ] `git diff --stat 6a06a27 HEAD -- package.json package-lock.json app.json plugins eas.json patches` shows only the build-number lines.
- [ ] tsc, vitest, jest green on master.
- [ ] `npm run ota -- "Muley: AI notice, readable dates, parent colours, New conversation fix"`; record the update group id in STATUS.md (Done recently) and push.

### Task 5: Web Muley tour

**Files:**
- Modify: `src/lib/tours/types.ts` (`TourCondition` += `'muley'`), `src/components/tours/tourConditions.ts` (holds `'muley'` when `useMuleyStore` config is ready and enabled).
- Create: `src/lib/tours/catalog/muley-staff.ts`, `src/lib/tours/catalog/muley-parent.ts`; register in `catalog/index.ts`.
- Test: `src/lib/tours/eligibility.test.ts` (muley tour listed only with the `muley` condition), `catalog.test.ts` and `components/tours/tourTargets.test.ts` (pass with the new targets).

**Interfaces:**
- `muley-staff`: id `muley-staff`, version 1, audience `{ roles: ['TEACHER','ADMIN'], when: ['muley'] }`, offer `{ kind: 'feature', from: <deploy time ISO>, title: 'Meet Muley', blurb: 'Your assistant: ask about your classes, and try it once.' }`, steps per the spec (launcher click, notice-continue click `realAction` + `optional`, starter click `realAction`, answer look `optional`, footer look, history look), all `platforms: ['web']`.
- `muley-parent`: same shape, roles `['PARENT']`, parent wording, offer `from` far in the future (`2099-01-01`) so it is never offered until parents are switched on; listed only with the condition.

- [ ] Tests first (eligibility), implement, vitest/tsc/eslint green; commit + push web; STATUS.md row (app: no change, tour is web-only).

### Task 6: Switch on and verify

- [ ] Supabase MCP: upsert `ai_assistant_settings` for `PLAYGROUND` (enabled true) and `ALHAADIACADEMY` (enabled true, role_teacher true, role_admin true, role_parent false, allow_writes true, allow_outward false, self_serve false, transcript_retention_days 90).
- [ ] Chrome on prod web as `teacher@playground.test`: the "Meet Muley" card is offered on home; the tour opens Muley, shows the notice, Continue, a starter answers. As `parent@playground.test`: the parent notice. Then check `request_events` has no 5xx on `/api/assistant`.
- [ ] Update memory (Muley ON for PLAYGROUND and Al Haadi staff) and STATUS.md step 00a done.
