# Muley: an AI notice, an over-the-air update, a tour, then Al Haadi

2026-11-30 · repos: schoolmule-backend, schoolmule (web), schoolmule-mobile (app)

## Why

Muley (the AI assistant) is about to be switched on for a real school. Apple's guideline 5.1.2(i) says an
app that sends personal data to a third-party AI must say so clearly and get the person's permission first.
The owner also wants teachers and admins walked through Muley, and able to try it, before it goes on for
real at Al Haadi.

## Order (the owner's)

1. The AI notice, on backend, web and app, merged and deployed.
2. Over-the-air (OTA) update of the app from master (runtime 1.0.4; both stores have 1.0.4 live).
3. A Muley tour.
4. Muley on at Al Haadi for teachers and admins, with changes allowed. PLAYGROUND back on too (planned in
   STATUS.md once both stores approved 1.0.4).

Each step ships before the next starts.

## Decided

- No Report button anywhere for now (owner, 2026-11-30): not on Muley's answers, not on the parents' weekly
  summary. Google Play's AI-content rule asks for one; the owner accepts that for now.
- Al Haadi: teachers and admins on, parents off, Muley may prepare changes (saved only when they press Save).
- Tour: a spotlight tour on the web; the app gets a short intro inside its notice (the app's tour framework
  is on an unmerged branch held for a simulator check).
- Nothing is tested by signing in as a real Al Haadi teacher (that would press Continue for them):
  end-to-end checks happen on PLAYGROUND.

## Non-goals

- Report / flagging, parents at Al Haadi, the app's spotlight tour, marks for Classwork-backed columns.
- App Store Connect / Play Console changes (App Privacy and Data safety already cover OpenAI).

## Anti-goals

- A notice people can get around (an old app build, the API directly).
- An OTA that carries a native change (it would crash, as 1.0.1 did).

## 1. The AI notice

**What people see.** The first time someone opens Muley, the panel shows the notice instead of the
conversation; they can't type until they press Continue. "Not now" closes the panel. Staff text:

> **Before you start**
> Muley uses OpenAI to answer. Your question, and the school records Muley reads to answer it (like class
> lists, marks and attendance, by student name), are sent to OpenAI.
> - Never sent: education numbers, contact details, health information or passwords.
> - OpenAI doesn't use them to train its models, and may keep them for up to 30 days to check for abuse.
> - Muley can be wrong: check what matters. Nothing changes until you press Save.
> [Privacy policy] [Not now] [Continue]

The parent text says "your children's grades, attendance and classwork that the school shares with you" and
has no Save line. Every claim already appears in the privacy policy's Muley section, which it links to.

**App.** The same notice in the Muley sheet. After Continue, the sheet's starter questions are headed
"Try asking" (the app's intro in place of a tour).

**Server (the guarantee).**
- Table `assistant_notice_acceptances` (user_id, view STAFF/PARENT, notice_version, accepted_at); one row
  per person, view and version. Removed with the person's account.
- `GET /api/assistant/settings` adds `notice: { version, accepted }` for the person's view.
- `POST /api/assistant/notice { version }`: the client sends the version it showed; anything but the current
  one is refused (so an old client can't accept text it never displayed).
- `POST /api/assistant/turns`, `/transcribe` and `/attachments` refuse with 403 `NOTICE_REQUIRED` until the
  current version is accepted.
- A client that shows the notice sends `X-Muley-Client: 2`. Without it, settings answers `enabled: false`,
  so Muley never appears on an app build without the notice (Android 1.0.3 has an older panel from the
  2026-11-28 OTA).
- The versions (staff, parent) are constants in the backend and in the shared client file holding the text;
  bump both when the text changes and everyone sees it once more.

## 2. Over-the-air update

After step 1 is deployed: on app master, check `package.json`, lockfile, `app.json` (anything but build
numbers), `plugins/`, `eas.json` and `patches/` against the 1.0.4 build commit `6a06a27` (today only build
numbers differ); tsc, vitest, jest; then `npm run ota -- "<what changed>"`. It carries today's Muley fixes
and the notice.

## 3. The tour (web)

A feature tour in the web tour framework (`src/lib/tours/catalog`), `muley-staff`, for TEACHER and ADMIN,
offered once on the home page while Muley is on for that person (a new tour condition `muley`), and listed
under ? → Tours:

1. Look: the Muley button. "Meet Muley, your assistant."
2. Click (for real): open it.
3. Look: the notice, if not accepted yet. "Read this once and press Continue." (Their action; no "Do it for
   me".)
4. Click (for real): a starter question, as a first try.
5. Look: the answer. "Muley reads with your own access. Tables like this are read only."
6. Look: the line under the message box. Wording that holds with changes on or off: Muley can get
   attendance and marks ready where the school allows it, and nothing changes until you press Save.
7. Look: Earlier conversations.

A `muley-parent` tour is written the same way and only offered once parents are switched on.

## 4. Switching it on

After step 3 is live: Observe → Muley (or the same upsert by SQL): ALHAADIACADEMY enabled, teachers and
admins on, parents off, changes on; PLAYGROUND enabled. Check on PLAYGROUND that the tour offers itself and a
first question works.

## Approaches considered

- **Chosen: web tour now, intro inside the app's notice.** Ships this week.
- **Merge the app tour framework first.** One tour on both, but blocked on a simulator check.
- Notice enforced only in the client: rejected (old builds and direct calls would skip it).

## Testing

- Backend: integration tests for the notice gate (settings, accept with the current and an old version,
  turns/transcribe/attachments refused before and allowed after, `enabled: false` without the client header,
  per view), account erase removes acceptances.
- Web: store tests for the notice state, the tour's catalog test; vitest, tsc, eslint.
- App: copied lib/store tests; screen test for the notice; tsc, vitest, jest.
- Manual: PLAYGROUND in Chrome, the tour end to end.

## Left to the builder

Component structure, table indexes, migration names, how the tour waits for Muley's answer.
