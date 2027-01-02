# School Mule - Full System Documentation

## Project Overview
School Mule is a comprehensive school management system with separate frontend and backend components.

**Frontend**: Next.js application (`/mnt/c/Users/husse/OneDrive/Desktop/Github/schoolmule`)
**Backend**: Separate Node.js API (`/mnt/c/Users/husse/OneDrive/Desktop/Github/schoolmule-backend`)
**Database**: Supabase PostgreSQL

## Database Schema (Supabase)

### Core Tables

#### users
- **Primary Key**: `user_id` (UUID)
- **Fields**: school, email, role, username, password, first_name, last_name, email_token, is_verified, school_token, is_verified_school
- **Purpose**: Authentication and user management for teachers/administrators

#### students
- **Soft delete (2026-10-28):** the table is `students_all`; `students` is a view of the rows with `deleted_at IS NULL`, so every query hides deleted students on its own. Schema changes go to `students_all` (new foreign keys reference `students_all(student_id)`), and after adding a column re-run the `CREATE OR REPLACE VIEW` in `schoolmule-backend/database/migrations/student_soft_delete_migration.sql`. Deleting a student only sets `deleted_at`; Students → Recently deleted restores. Nothing erases a student.
- **Custom fields (2026-11-26):** a school's own student fields live in `student_custom_fields` (label, type text/textarea/number/date/select/boolean, options, order; delete only hides, School Settings restores). A student's values are in `students_all.custom_fields` as `{ values: { fieldId: value }, notes: [{ label, value }] }`: a field with no value has no key, and notes are one-off facts about that student. The one set of value rules is `schoolmule-backend/services/customFields/values.js` (client mirror: `src/lib/studentCustomFields.ts`). Staff with `students` only; never sent to the parent or student portals. The forms import saves a question into a field through `registration_field_mappings.custom_field_id` (`src/lib/importMapping.ts`). Any new student column list (rollover, import) must carry `custom_fields` too.
- **Primary Key**: `student_id` (UUID)
- **Fields**: name, homeroom_teacher_id, grade, oen, mother_name, mother_email, mother_number, father_name, father_email, father_number, emergency_contact, school
- **Foreign Keys**: homeroom_teacher_id → users(user_id)
- **Homeroom for many (2026-12-29)**: Students → a small "Assign homeroom" link, shown only while someone in the list has no homeroom (the owner wants it quiet: no tick boxes or banner until it is pressed). `PUT /api/students/homeroom { studentIds, homeroomTeacherId | null }` (`students`) replaces the teacher they had, all or nothing: 409 and nobody changed if one is archived, deleted or not of this school and year. Rules and words: `lib/homeroom.ts`. On `PATCH /api/students/:id` a `homeroomTeacherId` left out is kept and null takes it away.
- **Purpose**: Student profile and contact information

#### classes
- **Primary Key**: `class_id` (UUID)
- **Fields**: school, grade, subject, homeroom_teacher_name, teacher_name, teacher_id
- **Foreign Keys**: teacher_id → users(user_id)
- **Purpose**: Class/course definitions

#### class_students
- **Primary Key**: (class_id, student_id)
- **Purpose**: Many-to-many relationship between classes and students

### Assessment & Grading

#### assessments
- **Primary Key**: `assessment_id` (UUID)
- **Fields**: class_id, name, weight_percent
- **Foreign Keys**: class_id → classes(class_id)
- **Purpose**: Assessment definitions for classes

#### student_assessments
- **Primary Key**: (student_id, assessment_id)
- **Fields**: score, status ('graded' | 'missing' | 'excused')
- **Purpose**: Individual student assessment scores. A blank cell (no row, or null score with status graded) is "not yet graded" and carries NO weight; `missing` counts as 0; `excused` never counts. The one grade engine is `schoolmule-backend/services/gradeEngine.js` (TS port for the live grid: `src/lib/gradeEngine.ts`). `student_excluded_assessments` is legacy and no longer read.

#### Changing a maximum under marks already given (2026-12-29)
A teacher edited a project out of 20 to 10 with its marks of 17 to 20 still there, and the class average passed 100%. Every edit of an assessment's maximum now goes through `schoolmule-backend/services/assessmentMax.js`: a save sent with `maxChange: 'ask'` (`PATCH /api/assessments/:id` and `/batch`) is refused with 409 `CONFIRM_MAX_CHANGE` and `data.changes` when a maximum changes on work that has marks; the form asks in the words of `lib/maxChange.ts` (`MaxChangeDialog`) and sends `'confirmed'` on a yes. A client that sends neither (an older app) is refused with `SCORES_ABOVE_MAX` only when a mark would end up above. Each change is kept in `audit_log` (`assessment.max_score`, before and after). Marks that are above their maximum anyway are named over the gradebook (`lib/scoresAboveMax.ts`). A new way to edit a maximum must do the same.

### Attendance System

#### class_attendance
- **Primary Key**: (class_id, student_id, attendance_date)
- **Fields**: status (attendance_status enum), from_general, teacher_status
- **Purpose**: Class-specific attendance tracking. Read only by the class roll and Muley.

#### general_attendance
- **Primary Key**: (student_id, attendance_date)
- **Fields**: status, school
- **Purpose**: General (daily) school attendance tracking. Every report, the parent portal, the student profile, the dashboard and analytics read this table only.

#### General attendance reaches classes (2026-12-15)
A save on General Attendance (`POST /api/attendance/general`, web, app or Muley) copies each mark into every class the student is in that day, in the same statement (`schoolmule-backend/queries/attendance.queries.js`). "In that day" means on the roster, the class is not archived, and its term covers the day (or, with no term dates, its school year does). The copied row is `from_general`, and the teacher's own mark is kept as `teacher_status` (CHECK: only while `from_general`). A later teacher save in a class makes the row the teacher's own again, and it stays that way until General Attendance saves that student again. Clearing the general mark brings back `teacher_status`, or leaves the class blank. The class GETs return `source: 'general' | 'class'`, and the class roll labels a `general` mark "From General Attendance" (the app says "From daily attendance") until it is changed (`lib/attendanceRoll.ts` `showsGeneralMark`). A class roll also reloads on the `attendance:general:<date>` topic. In production neither attendance table has `created_at`/`updated_at`, so never write them. Days saved before this went live are copied by `scripts/backfillGeneralIntoClasses.js` (dry run by default; `--to` must stop before the go-live day). Migration: `class_attendance_general_sync_migration.sql`.

#### Absence reasons and notes (2026-12-25)
An Absent or Late mark may carry a `reason_id` and a `note` (CHECK: on no other mark), in both tables; `class_attendance` also keeps the teacher's own under a daily copy (`teacher_reason_id`, `teacher_note`). They travel with their mark: copied into classes, kept underneath, brought back when the daily mark is cleared.

- **Reasons**: `attendance_reasons`, a list per school (label, excused, order, `retired_at`), edited in Admin Panel → School setup → Attendance Settings (`/admin-panel/attendance-reasons`, `school_setup`). A new school gets the eight defaults from a trigger on `schools`. A used reason can't be deleted (foreign keys, 409 `REASON_IN_USE`), only retired. Excused is read live from the reason, so changing it changes past days. No reason ("No reason given") counts as neither.
- **Saves**: an entry may name `reasonId` and `note`. A key left out (an older app, Muley) keeps what is stored while the mark is the same and clears it when the mark changes; Present always clears.
- **The note is for staff only.** Never select it in the parent or student queries. Families get the reason's label and `excused` (`/parent-portal/students/:id/attendance`). Muley is given neither; its saves keep them and its undo restores them (`actions/kinds.js` `writeMarks`).
- **Absences** (`/attendance/absences`, `attendance.daily`): `GET /api/attendance/general/absences` and `.csv`, up to 400 days, filtered on the server.
- Reports and analytics still count absences as before; they don't read reasons.
- `scripts/importAbsenceReasons.js` fills them from a DreamClass attendance export (dry run by default). Migration: `attendance_reasons_migration.sql`. Rules on the client: `lib/attendanceRoll.ts` (details), `lib/attendanceReasons.ts`.

#### Families report absences, and are told about them (2027-01-02)
Switches per school in Attendance Settings (`school_absence_settings`, no row means off; `GET`/`PUT /api/attendance/settings`), all off until the school turns them on: parents report, parents are told (and also when late), parents see arrival and pickup times (next section). Design: `docs/superpowers/specs/2027-01-02-absence-loop-design.md` in the workspace.

- **A report never marks anyone** (`absence_reports`: absent, late or early; days; time; reason; note). A parent writes one on their home or Attendance page (`/parent-portal/absence-reports`), the office writes one down after a call (Absences → Reported by families, `attendance.daily`, whether or not parents can). It belongs to who wrote it: another guardian sees it without its note and can't change it. Taking one back keeps the row (`cancelled_at`).
- **The rolls show it** under the child's name (`AttendanceRoll`'s `loadReports`). "Mark rest present" gives that child the reported mark, never Present (`bulkPresent` in `lib/attendanceRoll.ts`), and picking the reported mark fills in the family's reason. When the reports can't be read the roll says so. Any new way to mark many students must do the same.
- **A reason given after the mark** is offered on the roll and on the Absences page ("Use this reason"), never applied by itself.
- **Telling families** (`schoolmule-backend/services/absences/notices.js`, outbox kind `absence_notice`): a save of General Attendance for today queues one email and push per guardian for each child marked absent (and late, when switched on), held ten minutes and built from the marks as they are then. Nobody is written to when the family reported it, the mark has an excused reason, or it was put right. Once told "absent", a change to Late or Present sends "is at school". Class attendance tells nobody. The email's button opens `/parent/attendance?report=<studentId>&day=`, which opens the dialog.
- Rules in the server's words: `services/absences/rules.js`. Words on the client: `lib/absenceReports.ts` (the app has a copy). Migration: `absence_reports_migration.sql`.

#### Arrivals and pickups (2027-01-02)
The office's log of who came in late, left early and came back: Attendance → Arrivals and pickups (`/attendance/arrivals`, `attendance.daily`), table `student_sign_ins`, `/api/attendance/general/sign-ins`. Design: `docs/superpowers/specs/2027-01-02-arrivals-pickups-design.md` in the workspace.

- **A log, not two times a day**: each entry is `in` or `out`, so a child can leave and come back. In after in (or out after out) is refused (409 `ALREADY_SIGNED`): it is the same thing written twice. An entry can't be for a time that hasn't come; planning ahead is an absence report.
- **It marks nobody unless asked**: signing in a late arrival offers "Mark Late on General Attendance" (`markLate`), which saves the mark in the same transaction, copies it into classes and may tell the family, as any save there does. Leaving early never changes a mark.
- **Expected today** (`expectedOf` in `lib/signIns.ts`) is the late arrivals and early pickups families reported, until the child is signed in or out.
- **Both rolls say it** under the child's name (`AttendanceRoll`'s `loadSignIns`).
- **Who collected a child, and the note, are for staff only.** Parents see the times alone, and only where the school turned `familiesSeeTimes` on (`timesForFamily` is the one place that reads them for a parent). A day nobody marked comes apart, in `otherTimes`, because apps read `days` as marks. The dialog gets the guardians' names, never their contact details.
- A removed entry stays in the table, and a change or removal is in `audit_log` (`sign_in.change`, `sign_in.remove`). Migration: `student_sign_ins_migration.sql`.

### Notes and incidents (2027-01-02)

What staff write down about students: a private note, or an incident (kind, day, time, place, who was in it and how, what was done; open until the office closes it). `/student-notes` (`students` or `student_notes`), and the student profile's Notes tab. API `/api/student-notes`, tables `student_notes`, `student_note_students`, `incident_types`, `student_note_settings`. Design: `docs/superpowers/specs/2027-01-02-notes-incidents-design.md` in the workspace.

- **Who sees one** is decided in one place (`schoolmule-backend/services/studentNotes/reach.js`): its writer, people with the `student_notes` permission (full administrators by default, never the Office Staff preset by itself), and, when `teachers_see`, whoever teaches a student in it this year. Anyone else gets a 404, for reading and for changing. A new query takes its `WHERE` from there.
- **It belongs to the child, not to a school year**, so the routes are mounted before `resolveSchoolYear` and older rows of the same child are included.
- **A family never sees the record.** They read `family_text`, words somebody wrote for that one child's family (`FamilyShare`), on their Feedback page and in one email held five minutes (`family_note`, built from what is shared then). Never send a parent `body`, `action_taken`, the kind, the place or another child. Words that name another child in the record are asked about first (409 `NAMES_OTHERS`).
- **Who may share** is the school's choice (`family_sharing`: off, office, staff; off until a school turns it on). Turning it off leaves what was shared; it can still be taken back.
- **Who the family is** comes from the child's row in use (`IN_USE` in `studentNotes.queries.js`), whichever year's row the note is on: the office takes a guardian off this year's row only, and last year's still has the link. Anything else that tells a family about an older row must do the same.
- **Nothing typed is lost, and nothing is overwritten**: both dialogs ask before leaving with words in them, a change carries the `updatedAt` it was opened on (409 `CHANGED_SINCE`), and "Got it" carries when the words it was pressed on were written (409 `WORDS_CHANGED`). What the office shared is the office's to take back, by removing the record too.
- **New words** reset "Got it" and email nobody. A child whose family was told can't be taken out of the record (409 `FAMILY_TOLD`) until sharing stops.
- **The office's email** about a new incident (`incident_report`) says the kind and the day only, never who or what.
- Every change is in the activity log without its words. Rules and words on the client: `lib/studentNotes.ts` (the app has a copy). Migration: `student_notes_migration.sql`.

### Report Cards

#### report_cards
- **Primary Key**: (student_id, term)
- **Fields**: student_name, file_path, generated_at, grade
- **Purpose**: Generated report card storage

#### report_card_feedback
- **Primary Key**: (student_id, class_id, term)
- **Fields**: work_habits, behavior, comment
- **Purpose**: Teacher feedback for report cards

### Security

#### password_reset_tokens
- **Primary Key**: `token` (UUID)
- **Fields**: user_id, expires_at
- **Purpose**: Password reset functionality

### Audit, AI usage and asset history (2026-11-26)

#### audit_log
- **Purpose**: who changed what, and what it was before. Append-only; written only through `schoolmule-backend/services/audit/auditLog.js` (`record()` never throws). `changes` holds ids, labels and values only, never an education number or a contact detail. `actor_name` keeps who did it after their account is deleted.

#### Activity log (2027-01-02)
What a school's full administrators read of `audit_log`, and who signed in: Admin Panel → Activity log (`/admin-panel/activity`, `GET /api/activity`, `/filters`, `/sign-ins`). Web: `components/activity/`, rules and words in `lib/activityLog.ts` (the app has a copy). Design: `docs/superpowers/specs/2027-01-02-activity-log-design.md` in the workspace.

- **A new kind of change a person can save should write a line**: `activity.log(req, { action, entityType, entityId, summary, changes })` from `schoolmule-backend/services/activity/log.js`, after the save, in plain words ("Archived Adam Haddad"). Put the action in `services/activity/kinds.js`, under the heading it is listed by, or under `OURS` when it is SchoolMule's own doing from Observe, which a school doesn't see; a unit test fails otherwise.
- **The log never fails a save.** Anything read only for it goes through `activity.look()`. Contact details, medical notes, addresses, the education number and staff notes are `hidden` fields: that they changed is kept, never the value.
- **Marks and kindergarten ratings save by themselves**, so `services/activity/marks.js` keeps one line per person and class for 15 minutes, with each mark's first value and its last, written after the answer. Draft scores on unpublished turn-in work aren't marks.
- **Muley records its own changes**; its requests carry `X-Muley-Save`, so the route doesn't write them twice.
- **Days and times come from the server in the school's time zone** (`day`, `time`); the page never works one out.
- **Sign-ins** are `login_events`, kept 90 days: who, when, what kind of device and failed tries on the school's accounts, never an address or an IP.

#### ai_usage_daily
- **Primary Key**: (user_id, day, feature)
- **Purpose**: requests and tokens per person, day (America/Toronto) and AI feature. Backs a daily limit per person (`AI_USER_DAILY_REQUESTS`, default 400) and a monthly limit per school (`AI_SCHOOL_MONTHLY_TOKENS`, default 40,000,000) in `schoolmule-backend/services/aiUsage.js`. The web AI routes report through `POST /api/ai-usage/start` and `/record` (`src/lib/server/aiUsage.ts`); everything fails open.

#### school_asset_versions
- **Purpose**: the file a school's logo, principal signature or stamp was before it was replaced, deleted or written over by a restore (newest ten each, in the private `school-assets-history` bucket). An upload or delete keeps a copy first and refuses to go ahead when it can't. School Assets lists them under each asset and restores one.

### AI model
- Every AI feature names its model in one helper per repo: `src/lib/server/openaiChat.ts` (web routes) and `schoolmule-backend/services/openaiChat.js`. Default `gpt-6-luna`; `OPENAI_MODEL` overrides it.

### Muley, the assistant (2026-11-27)
- **Backend** (`schoolmule-backend/services/assistant/`): an agent loop over OpenAI's Responses API behind `POST /api/assistant/turns`, streamed as JSON lines. Tools call the app's own routes with the person's token (`tools/dispatcher.js`), so Muley can only do what the person could; the model sees short refs (`c1`, `s2`), never ids, and no education numbers or contact details.
- **On or off**: one `ai_assistant_settings` row per school (no row means off; per role; `allow_writes` lets it prepare changes). `ASSISTANT_ENABLED=false` switches it off everywhere. The platform owner switches schools in **Observe → Muley** (`/observe/muley`, `GET`/`PUT /api/assistant/platform/settings[/:school]`).
- **AI notice** (2026-11-30, Apple 5.1.2(i)): before a person's first question the panel shows `lib/muley/notice.ts` (a staff text and a parent text, each with a version) with Not now / Continue. Continue posts `POST /api/assistant/notice { version }` (the version shown; any other is 409 `NOTICE_OUTDATED`), stored per person, notice view (STAFF for admins and teachers, PARENT) and version in `assistant_notice_acceptances`. `/turns`, `/transcribe` and `/attachments` answer 403 `NOTICE_REQUIRED` until then (`middleware/requireNotice.js`). Clients send `X-Muley-Client: 2`; without it `GET /settings` says off (`CLIENT_TOO_OLD`), so an app build from before the notice never shows Muley. To change a text, bump its number in `lib/muley/notice.ts` and `schoolmule-backend/services/assistant/notice.js` together: everyone reads it again. Every claim in it must also be in the privacy policy's Muley section. The web tour `muley-staff` (condition `muley`) walks staff through it; `muley-parent` is held back (`from` 2099) until parents are switched on somewhere.
- **Changes**: a tool only *prepares* a change (`assistant_actions`, status `pending`) and shows a Now/New card; nothing is written until the person presses Save (`POST /assistant/actions/:id/apply` with the preview's hash). Save re-reads the data and refuses with the students that changed since the preview (409 `STALE`, `data.conflicts`); Undo works for 14 days. Kinds live in `services/assistant/actions/kinds.js`, each with a `title` that names it in the activity log (`KIND_TITLES`; a new kind needs one): class attendance, daily attendance (by homeroom, grade or school; a stored title names the homeroom's grade, never "Your homeroom"), scores, report card comments (grades 1-8, written by Muley and sent with each student's learning skills unchanged, so the route's word limit and lock still decide), who counts in the class average, and the school's logo/stamp/signature (from an image attached in the panel: `POST /api/assistant/attachments`, kept in the private history bucket under `<school>/muley-uploads/<userId>/`; Save goes through `POST /api/school-assets/from-assistant`).
- **Reads**: classes (`list_classes` takes `scope` mine/all plus grade and subject: never the whole school's list unfiltered; the class on the page is handed to the model, which uses it without looking it up), rosters, attendance (one day, or a period via `GET /api/attendance/class/:classId/range` and `/general/range`; a period says how many students were marked each day), gradebook, the site guide (`services/assistant/guide/catalog.js`; `guide/find.js` weighs each word by how many pages use it, a "my" question favours the person's own pages, a page they can't open ranks behind one they can, and a button shows only when most of the words match one page; every `path` must be a real page), and the Analytics page's numbers (class and student insights, who needs attention with `scope` mine (the classes they teach) or school, scored by `services/assistant/tools/shape/atRisk.js`, a copy of this repo's `lib/analyticsUtils.ts` `computeAtRiskScore`: change both together, and rankings by grade or by subject across its classes, staff only). `get_subject_averages` compares subjects (each subject's average this term from `GET /api/analytics/overview`'s `bySubject`; for one grade, its classes' `classAvgAll` weighted by `gradedCount`), with `only` and `exclude` by the school's subject names. `get_schedule` reads the published timetable: the person's own (`/my-schedule`), another teacher's or a grade's (`/school-schedule`), for a weekday (its next date, counting today) or the school week, and says a day the calendar marks closed. `list_classes` marks `thisTerm` when classes from several terms share a name, so "Grade 4 Math" never gets a "which term?" (2026-12-06).
- **Understanding** (2026-12-06, PROMPT_VERSION 15): each turn names the school's own subjects for the year in use (`store.subjectsOf`) and the prompt's "What people mean" section tells the model to map everyday words to them (gym/PE → Physical Education); there is no synonym table in code. Ranking questions never pick a class first; several names in one request are several people. The last model request of a turn (`ASSISTANT_MAX_MODEL_CALLS`, 8) is sent with `tool_choice: "none"` after a note to answer with what it found, so a turn ends in an answer rather than only the step-limit error.
- **Results**: a tool result over 8,000 characters keeps the start of its longest list and says how many were left out (`tools/registry.js` `fitToLimit`), so put what matters most first. Table card columns may carry `format: 'date' | 'daterange' | 'percent'` with ISO days (and percents as numbers or "72.7%"); the web and the app write them out with `lib/muley/format.ts`. A card's title and subtitle are written by the backend (`tools/shape/format.js`: "Mon, Nov 30"). `ask_user_to_choose` refuses made-up options beside real ones, the same option twice, and "which child" to a parent with one.
- **Parents** (`role_parent`): their own prompt and a family tool set that reads only `/api/parent-portal` (`services/assistant/tools/parent/family.js`); never change tools. `/api/assistant` is on the parent API gate's allowlist, and Muley's router decides. The panel takes the parent portal's amber (`components/muley/tone.ts`): every coloured piece (links, options, steps, the message box) reads the tone, never a hardcoded cyan.
- **Attachments and voice**: attached images are rows in `assistant_attachments`, removed after two days by the retention sweep. `POST /api/assistant/transcribe` turns a recording into text for the composer (OpenAI `gpt-transcribe`, nothing stored); the web records with MediaRecorder, the app with expo-audio (hidden on builds without it).
- **Log**: Admin Panel → Muley activity (`/admin-panel/muley`, full admins, `GET /api/assistant/log`) lists every change prepared, saved and undone.
- **Observe → Muley → Conversations** (2026-12-01, platform owner only): every school's conversations, newest first, filtered by school, view and person (`GET /api/assistant/platform/conversations`, a page at a time; `next` is the last row's `last_message_at::text` and id). One opens read only as the person saw it (`GET …/platform/conversations/:id`, drawn by `MuleyMessage` / `MuleyChangeCard` with `readOnly`: links don't navigate, options and Save/Undo are gone, a change card says what became of it), and each opening writes `assistant_conversation.read` to that school's `audit_log`. Web: a panel and dialog (`components/observe/MuleyChats.tsx`); app: a Schools / Conversations switch and `/observe/muley-chat/[id]`. **The privacy policy still says Muley's conversations are "visible only to the person who had them"**: the owner chose (2026-12-01) to update it later. Change that paragraph in `src/app/(prelogin)/privacy/page.tsx` before relying on this view.
- **Web**: `components/muley/` (launcher, panel, `MuleyChangeCard`), `store/useMuleyStore.ts`, `lib/muley/` (stream reducer, page context). After a Save or Undo the store announces topics (`lib/muley/dataChanges.ts`); the class attendance roll and the gradebook reload when theirs is named. A new kind of change needs its page to listen for its topic.
- **Panel size** (2026-11-30, `lib/muley/panelSize.ts`): from `md` up the panel is a compact window at the top right or the full-height right panel, picked with the header's arrows button and remembered per person on the device (`hooks/useMuleyPanelSize`, localStorage `sm.muleySize:<userId>`; compact until they pick). On a phone it is a sheet whose header drags it between tall and half height (no dimming at half, so the page above is usable; typing brings it back up; pulled well below half it closes); the stops and let-go rules are the pure `sheetStops` / `dragSheetTop` / `settleSheet`. The app copies all of it (iPad: window or side panel; phone: the same drag with a PanResponder).
- **The button** (2026-12-27): a named "Ask Muley" button in every page's title row (`components/muley/AskMuley.tsx`; `PageHeader` places it, full-screen bars use `AskMuleyInBar`) and Muley's face in the phone's top bar. Nothing floats over the page any more.

## Help and contact (2026-12-30)

One page for staff and parents, `/support` (`components/support/`); `/contact-us` redirects to it. Students have none.

- **Who sees the phone number:** teachers and the office only (`lib/supportContact.ts` `showsSupportPhone`, by the view they are in), for texts and WhatsApp, not calls. Never parents, never the website: it is the founder's own phone (the owner's choice, 2026-12-30). Everyone gets info@schoolmule.ca and the form.
- **The form** posts `POST /api/email/ticket { issueType, description, contactEmail }`. The server takes the name, role, school and account email from the session, and sends to info@schoolmule.ca with a blind copy to `SUPPORT_EMAIL`; Reply-To is the address typed. Older app builds also send `username` and `school`, which are ignored. A new topic goes in `SUPPORT_TOPICS` and in `TOPICS` in `schoolmule-backend/controllers/email.controller.js`.
- **Help is a plain link** to this page, in the sidebar and the phone's bar. Never a menu (the owner, 2027-01-02).
- **Guided tours** (`components/tours/TourList.tsx`) are on What's New for staff. Parents have no What's New, so theirs are at the foot of this page; students keep the ? in their top bar (`ToursButton.tsx`).
- The website's `/contact` and `POST /api/email/contact` are separate: signed-out visitors, limited to 5 an hour per network.

## Certificate Templates (2026-12-16)

The certificates printed and emailed from a Student View, designed by each school in Admin Panel → School setup → Certificate Templates (`/admin-panel/certificate-templates`, needs `school_setup`).

- **A design is a closed set of choices**, never markup: paper (Letter or A4, landscape), top of the page (logo, name or both), text and accent colour, frame (double line, corners, bands, none), lettering (classic, modern, script name), the size of the student's name, title, line above the name, message with blanks (`{student}` `{grade}` `{average}` `{award}` `{school}` `{date}`), grade and average on or off and the words before the average, the date (the day it is printed, or one the design fixes) above or below its line in three formats with its own word under the line, one or two signers and the stamp. `schoolmule-backend/services/certificates/design.js` `normalizeDesign` is the one check, run on everything stored, previewed or printed. A new choice is added there, in `templates/certificateTemplate.js` (the one renderer) and in `src/lib/certificateDesign.ts` (labels only).
- **Tables**: `certificate_templates` (school, name, `design` JSONB, `is_default`: one per school; the school's first template becomes it) and `student_views.certificate_template_id` (ON DELETE SET NULL). Migration: `certificate_templates_migration.sql`.
- **Which design prints** (`services/certificates/templates.js` `resolveDesign`): the template picked for this print (`templateId` in the body of `certificates.pdf`, `/email`, `/email/student/:id`; `'default'` skips the view's own), else the view's, else the school's default, else the built-in design (`designFor`: a school's logo colours in `SCHOOL_DESIGNS`, otherwise charcoal). `paper` in the body wins over the template's.
- **What the school supplies** (`services/certificates/context.js`): its name and principal from School Settings, and the logo, principal's signature and stamp from School Assets. A signature that prints takes the name's place above the line (the owner's rule, 2026-12-16: the signature alone, never both); with the signature off, or none on file, the name prints. A school with neither on file gets a blank "Authorized Signature" line. Dates are written in the school's timezone.
- **One renderer, on the server.** The web never draws a certificate itself: `POST /api/certificate-templates/preview` answers the page's HTML (fonts by URL from this app's `/report-fonts` and `/certificate-fonts`, images as 1-hour links) and `components/certificates/CertificatePreview.tsx` shows it in a same-origin frame with no script, two frames taking turns so typing never flashes. `preview.pdf` is the real print; `preview.png` is the picture the app shows. The script lettering's fonts live in `schoolmule-backend/vendor/certificate-fonts` and `public/certificate-fonts`: keep the two the same.
- **Free layout** (2026-12-16): a design may carry `layout: { orientation, elements }`, the certificate as loose pieces placed by hand (text with blanks, the logo/signature/stamp or an uploaded picture, a line, a box), each at a place in percent of the page; text sizes and thicknesses are hundredths of the page's width. When a layout is there the template draws its pieces and only `paper`, the two colours and the date choices of the simple design still apply. `POST /free-layout` turns a simple design into one (`services/certificates/layout.js`, laid out by eye to match), once and never back. Only a free layout can be portrait. Uploaded pictures (`POST /uploads`, redrawn as WebP) live in the `school-assets` bucket under `<SCHOOL>/certificates/`; a path outside the caller's own folder is never read (`context.js` `signUploads`). A text piece whose blank is empty for a student is left off; `fit` sets a long line smaller by an estimate of its width (no script runs in the page). The editor is `components/certificates/FreeLayoutEditor.tsx`: a transparent sheet over `CertificatePreview` for picking, dragging and resizing, which moves the piece inside the frame's DOM while the pointer is down and commits on release; its snapping and resizing are the report designer's `geometry.ts`, its rules `lib/certificateLayout.ts`. The report engine itself is not used: it has no landscape pages, and changing it would touch report cards.
- **A view's own certificate**: on a Student View without one, Edit certificate offers "Design one just for this view" (`/admin-panel/certificate-templates/new?forView=<viewId>&viewName=…&from=<default template>`): the new template starts as a copy of the default, and its first save also has the view print with it.
- **Builder** (`/admin-panel/certificate-templates/[templateId]`, `new` for a new one): `CertificateControls` (three tabs), the starting looks, `GET /setup` (what is on file, and two colours picked from the logo by `services/certificates/colors.js`). Save is explicit; the list page renames nothing in place: Edit, Duplicate, Make default, Delete.
- **Muley designs it** (`POST /suggest`, `services/certificates/suggest.js`, feature `certificate_design` in `ai_usage_daily`): the model is told the school's name and the description, never a student, and only writes wording; its answer is laid over the open design on three fixed looks and goes through `normalizeDesign`. Every school has it, under the usual AI limits.
- **Student View**: the Certificates button opens `components/student-views/CertificatesModal.tsx` (template, paper, a preview with the first selected student, Download and Email). Whoever may edit the view has their pick remembered (`PUT /api/student-views/:viewId/certificate-template`); for anyone else it lasts for that print. Each row has an eye that shows that student's certificate on the page (`CertificatePreviewModal.tsx`), and `school_setup` holders get "Edit certificate" in the header (the view's template in the builder, else the templates page).
- **A view's list is kept for five minutes** (`schoolmule-backend/services/studentViewCache.js`, keyed by the view, its criteria and `updated_at`): the page, each certificate, preview and email of one visit share one evaluation. The page says "as of" and Refresh (`POST /evaluate?fresh=1`) works it out again. The evaluator reads every class of a term in one query (`selectScoresForClasses`); it used to run one query per class, which is why a view took so long to open.

## Forms: files, tick boxes and signatures (2026-12-24)

Three field types on registration forms (`file`, `checkbox`, `signature`) beside the older ones, and instructions (`help_text`) under any question. A field can't change to or from these types.

- **Files** go straight from the browser to the private `form-files` bucket (web: resumable, `hooks/useFormUploads.ts`; app: one streamed PUT, `platform/formUpload.ts`), never through the API. `POST …/uploads` reserves one row for one form and one field and returns a signed upload plus a secret only that browser holds; `…/complete` has the server check the stored file's size and first bytes (`schoolmule-backend/services/forms/fileTypes.js` is the allowed list); submitting claims the rows in the same transaction. Staff open a file through `GET /registration/submissions/:id/files/:fileId` (a five-minute link, behind the forms permission and the school check) or `files.zip`. Never put a storage link in an export, a Sheet or an email: those carry file names and a link to `/admin-panel/forms/submissions/<formId>?submission=<id>`. File names stay out of logs.
- **Limit**: 50 MB a file. To raise it, change the Supabase project's global limit, the bucket's `file_size_limit` and `FORM_UPLOAD_MAX_MB` together.
- **Clean-up** (`services/forms/cleanup.js`, on Railway only): files never submitted go after 48 hours, and a trigger queues the stored file of every deleted row, so any way of deleting a response or form removes its files.
- **Tick box**: no options is one box ('Yes'/'No'); options make a list (stored as an array, shown as text).
- **Signature** (`registration_form_signatures`): the drawing or typed name, the printed name, the server's time, the form's exact wording and the answers as signed. A trigger refuses every update. Staff edits to other answers show as "Changed after signing" (worked out from `signed_answers`). If the form's wording changed while it was open, submitting answers 409 `FORM_CHANGED` and asks for a new signature.
- Migration: `form_files_signatures_migration.sql`.

## Admissions: families, seats and Accept (2027-01-02)

Built on the same registration forms; one that uses none of it is as it was. Design: `docs/superpowers/specs/2027-01-02-admissions-design.md` in the workspace.

- **A family's form**: a question marked "Ask for each child" (`perChild`, never on a signature) lets a family send several children at once. **One response per child**, tied by `family_id`; what the family answered once is copied onto each, and a family's file is a row on each response for one stored file (the deletion trigger keeps it until the last row goes). Answers live by `slotOf(child, fieldId)` on the page (`lib/familyForm.ts`).
- **Guardians** is a question type (name, relation, email, phone, for up to eight people). `answers` has it as text and `guardians` has the people. Like files, ticks and signatures, a question can't change to or from it.
- **Seats**: for the whole form and for the answers of one dropdown or choice question, taken by responses whose status `takesSeat` (not Waitlist or Archived; a school decides for its own statuses). Counted live, given out under a lock on the form. A family is never told numbers, only "full", and joins a waitlist only by sending the form again after being told (409 `SEATS_CHANGED`). Nobody on a waitlist pays. Nobody is moved up by themselves. Rules for the office's side: `lib/formSeats.ts`.
- **First and last day** are days in the school's time zone. A form that isn't taking responses answers 404 with `NOT_OPEN_YET`, `CLOSED` or `FULL`, and the page says which.
- **One payment for a family**: it stands on the first child who pays, and the others name that response in `paid_with`. Always find a response's payment through `COALESCE(paid_with, submission_id)`. A response whose payment covers a brother or sister is deleted only with the whole family. `siblingPercentOff` comes off everything after the first child who pays (`priceFamily`, on both sides).
- **Accept** (`components/registration/Accept`, words in `lib/acceptForm.ts`, `schoolmule-backend/services/admissions/accept.js`; `forms` and `students`): adds the student, or fills in only what is blank on the one who is here, puts their guardians on the file, their grade's classes and homeroom teacher, and sets the built-in status Accepted. The preview and the save make the same plan from the database as it is; only the office's choices travel. **A name and a grade never decide by themselves that a child is a student already** (`sameChild.js`): a birthday, an education number or a parent's address has to agree, or their own signed-in parent picked them and typed the same name. An update that would put a new address or person on a student's file is asked about too, because anybody can send the form. A student who is in classes keeps those. Inviting the parents is a tick box, off at first, and only for the current year. Undo is the import's own.
- **Older apps** don't send `?v=2`: a guardians question reaches them as a long text question, and they send one child.
- Migration: `admissions_migration.sql`. It also gives every school its built-in statuses.

## Ready-made forms, describing one, and Share (2027-01-02)

- **The wording lives on the server** (`schoolmule-backend/services/forms/templates.js`), so the website and the app show the same six forms with the school's own grades. Labels are worded so an import fills student files (`SUGGEST_RULES`). `readFirst` is for the school, never for families. No health card, SIN, waiver or "required by law" wording.
- **Nothing is saved until "Use this form"** (`startForm`: the form, then its questions; the form is taken away again if they fail). `components/registration/Start` is the gallery, the look first, and the public form's own questions to try out.
- **Blanks** read `[Add the date]`. A form with one left can't be published (400 `BLANKS_LEFT`; `blanksLeft` here, `blanksIn` there). Compare words, never the HTML: the editor saves every space as `&nbsp;`.
- **Describe it** (`POST /registration/form-drafts`, `services/forms/draft.js`): OpenAI is sent the school's name, its grades and the words typed, and the privacy policy says so. The server, not the AI, writes names, grades, guardians, signatures and trip permission, leaves a trip's risks blank, and drops what a school shouldn't ask, saying what in `checks`.
- **Share** (`components/registration/Share`): link, QR code and a note, after Publish and from a published form. The note can go out as an announcement (`presetTitle`, `presetBody`); nothing is sent by itself.
- Browser test: `e2e/form-start.spec.ts`.

## Media Library (2026-12-25)

A photo and file drive for staff: `/media-library`. **People see only what they own or what has been shared with them.** `media` (Admin by default; off for teachers) gives a page of one's own: folders, uploads, sharing what one owns. `media.manage` (Admin) sees and manages everything. Someone with neither gets the page only while something is shared with them, showing only that. Design: `docs/superpowers/specs/2026-12-25-media-library-design.md`.

- **On or off**: one `media_library_settings` row per school (no row means off; limit 50 GB). Observe → Schools switches it and sets the limit (`PATCH /api/observe/schools/:code/media-library`). `GET /api/media-library/status` answers `enabled: false` while the switch, a table or the bucket is missing, and the link disappears.
- **Access is decided in one place**: `schoolmule-backend/services/media/access.js` (`Reach`). Every list, count, search, thumbnail, link, bulk action and Undo goes through its `sees`/`changes`/`mayAdd`… rules, as SQL or in memory. Never test `media` or an owner anywhere else; a new query takes its `WHERE` from there. Only the server's `canEdit`, `canAdd` and `canShare` decide what a client offers.
- **Shares** (`media_library_shares`, `sharing.js`): on a folder (everything in it, now and later) or a file, to a person or to all staff (`user_id` null), at view / add / edit; the highest wins. Only an owner or `media.manage` shares. One outbox email and push per share (`media_share`). `media_library_hidden` is a person's own "Remove from my list"; it takes no access away.
- **Copied links** (`/media-library/open?folder=|file=`, `lib/media/links.ts`): an id and nothing else. "Any staff member with the link" (`link_open`) gives a person who opens it a view share marked `via: 'link'`. Everyone else gets the same "You don't have access to this", whether or not the thing exists.
- **A move that changes who can see something** answers 409 `WHO_CAN_SEE` with how many people, until it is sent again with `confirmed`.
- **It changes under an open page**: `GET /status` carries a `stamp` of what the person may see. The sidebar asks every minute and an open page every 20 seconds, so a link appears after a first share and goes with the last. View links last an hour at most, originals ten minutes: that is how long a link that was already open goes on working after access is taken away.
- **Files never pass through the API.** `POST /items` reserves a row (`pending`, one per `clientKey`) and returns an upload ticket per object; the device sends the untouched original, a ~2048 px screen copy and a ~400 px thumbnail straight to the private `media-library` bucket (web: resumable, `lib/media/sendObject.ts`); `POST /items/:id/finish` has the server check each object's real size and first bytes. Calling it twice is harmless. Paths hold ids only; file names never go in logs.
- **One storage module**: `schoolmule-backend/services/media/store.js` is the only file that knows Supabase. Never call storage for this feature from anywhere else, and never use Supabase's image transformations.
- **Never load an original just to show it.** Grids use `thumbUrl`, the viewer asks `/items/:id/link?of=view`; `of=original` is for downloads. Read links are kept on the row and handed out again, so browsers cache them.
- **Space**: `used_bytes` is kept by triggers and counts pending files and the trash. An upload that would pass the limit is refused under a row lock.
- **Trash**: 30 days, then `services/media/cleanup.js` (Railway only) erases; pending rows go after 48 hours. A trigger queues the stored objects of every deleted row, so any way of deleting a row removes its files.
- **Upload queue**: `lib/media/uploadQueue.ts` is shared word for word with the app; each side gives it a `device` (read the date, make the copies, send, wait for the network). It lives in `store/useMediaUploadsStore.ts` and shows in the shell's `UploadTray`, so it goes on while the person visits other pages.
- **Works like Google Drive** (spec: `docs/superpowers/specs/2026-12-25-media-library-design.md`, "The Drive experience"). The rules are pure and shared word for word with the app: `lib/media/selection.ts` (some keys, or everything less some), `listState.ts` (the loaded files, what a change does to them, headings over what isn't loaded), `grid.ts` (where every cell stands: virtual rows, box select, arrow keys), `words.ts` (every sentence). `components/media-library/useActions.ts` shows a change first and saves it after; put it back and say why when it fails.
- **Bulk actions are one request** (`POST /actions`). "Select all" sends the place, its filters and the moment it was counted (`asOf`), never ids, so a file added later is left alone. The server does what the person may do and answers what was `left`, `why`, and what was `gone`. Undo is `POST /changes/:id/undo` and takes back exactly what that change did (`media_library_changes`, kept 2 days).
- **Dragging** is our own pointer code (`usePointer.ts`), not `@dnd-kit`: a box and a drag start with the same press, and only the rows on screen exist. The browser's drag events are only ever files from the computer (`useFileDrop.ts`), so moving and uploading can't be confused. Drop targets carry `data-drop`.
- **The bottom of the screen** is shared: the upload panel, the Undo message, the phone's selection bar and Muley keep clear of each other through `store/useCornerStore.ts` and `lib/media/corner.ts`. Anything new that is fixed at the bottom should too.
- **Videos** (2026-12-26): MP4, MOV, M4V and WebM. The original stays as it was sent; browsers and phones play a copy (`play_path`: H.264/AAC MP4, at most 1080p, no location) that the **media worker** makes. The worker is its own Railway service from the backend repo (`workers/media.js`, `workers/media.Dockerfile` with ffmpeg), takes one row of `media_library_jobs` at a time (`services/media/jobs.js`, `worker.js`, `convert.js`) and streams through its disk. Until then an item's `video.state` is `preparing` (then `ready` or `failed`, with Try again), its original can be downloaded, and an open page asks `GET /items/look?ids=` until it changes. A play link outlasts the video. Only the media viewer plays them (`ViewerFile.kind: 'video'`, `components/media/VideoPlayer.tsx`); nothing loads before Play.
- **Sharing with families** (2026-12-26): a folder can be a photo album in the parent portal (`/parent/photos`). It has its own switch per school (`media_library_settings.families_enabled`, Observe → Schools) and needs `media.manage`; it has nothing to do with staff shares. `schoolmule-backend/services/media/albumRules.js` is the one place that says which families an album is for and what they see (`PARENT_SEES`, `IN_AUDIENCE`): every parent query and email takes its condition from there. An album is for the whole school, grades or classes of one school year, read live, so a child who leaves the class takes the access along.
- **What families see is a list, not the folder** (`media_library_album_items`: shown, waiting or hidden). Anything added or moved in later waits for review; folders inside are left out unless ticked. Parents get album item ids and the album's title only: never a folder name, a file name, who added it, or a link to an original. A move or deletion that takes something from families answers `WHO_CAN_SEE` with `data.families`.
- **What families download is its own copy** (`family_path`, made by the media worker in `familyCopy.js`): JPEG, PNG and WebP keep their exact pixels with every tag removed but the turn and the colour profile; HEIC becomes a JPEG at quality 92; a video is the 1080p playing copy. An item shows up once its copy is ready. `npm run check:media` in the backend (needs exiftool, heif-convert and ffmpeg, so run it in the worker's image) proves that no location is left.
- **Telling families** (`albumNotices.js`): one email and one push per family when an album is shared, once its copies are ready; later photos tell nobody unless staff press "Tell families about new photos", at most once a day. The email follows `notification_prefs.photo_albums`.
- **Limit per file**: photos and documents 100 MB, videos 2 GB (`MEDIA_LIBRARY_MAX_VIDEO_MB`), never more than the Supabase project's global limit, which the server finds out itself (`store.largest()`). Raising that one setting is enough.
- **Large uploads**: over 500 MB asks first, and a batch that doesn't fit is refused before anything is sent (`checkUpload`). A try that got further starts the retry count again, so a long upload outlives drops and its two-hour ticket.
- Migrations: `media_library_migration.sql`, `media_library_drive_migration.sql`, `media_library_sharing_migration.sql`, `media_library_videos_migration.sql`, `media_library_families_migration.sql`. Tests: `mediaAlbums.routes.test.js` (families), `mediaLibrary.routes.test.js`, `mediaVideos.routes.test.js`, `mediaSharing.routes.test.js` (every kind of access against every route: add a new route there), `lib/media/*.test.ts`.

## Self-serve schools (2026-12-29)

A principal makes their own school at `/start` and lands signed in as its first admin on `/get-started`. Schools made in Observe → Schools are "founder" schools. The API is open only while the backend's `SELF_SERVE_SIGNUP` is `on`.

- **`/start`** (`components/start/`, rules `lib/schoolStart.ts`, calls `services/schoolSignupService.ts`): account (Google or a 6-digit code), then the school. Nobody is signed in until the school exists; until then the server's ticket carries the proof of their email, in the body, never in an address. The link name they pick is the school code in small letters and never changes.
- **Its sign-up page**: `/signup/<link name>` works at once. A self-serve school is not in the grid on `/signup` unless the owner lists it, but turns up in search there.
- **Get started** (`components/getStarted/`, `lib/schoolSetup.ts`, `services/schoolSetupService.ts`; full admins): the checklist is ticked from `GET /school-setup`. "Hide this page" hides it for every admin; School Settings brings it back. The welcome email opens it: signed out, that goes through `/login?next=`, and only an open checklist is landed on (`landingFor`). What's New waits here and on the sign-up pages (`newsWaits` in `lib/authRouting.ts`). Where the server can read lists (`features.listImport`), the drop zone comes first and adding by hand is the quiet way (see Bring in your lists).
- **Sign-up page tool** (Admin Panel → People → Sign-up page, `users`; every school has it): `components/signupShare/`, the link, QR code and poster. Each copy, download and print posts `/school-setup/shared`, but only for someone with `school_setup` and never in a "view as" preview (`useNoteShared`).
- **Session fields** (`SessionExtras`, `services/sessionSync.ts`): `schoolSlug`, `schoolTrialEndsAt`, `schoolSetupOpen`. After changing something the session carries (the logo, the checklist), call `refreshSession()`.
- **The trial line and Get started never show for a school that wasn't self-made.** The server sends such a school a null `schoolTrialEndsAt` and a false `schoolSetupOpen`: read those (`trialLineFor`, `getStartedShows`), never the school's code. The trial line is for full admins, on the web only; the app shows no trial wording. What happens when a trial ends is in Plans and billing, below.
- **The founder's password** (2027-01-02) is chosen beside the 6-digit code (`StartPassword`) and sent with `POST /school`. Only `StartFlow` has it, in memory: never put it in `StartProgress`, which is written to the tab's storage (`saveProgress` keeps named fields only). After a refresh the school step asks again. With Google it is optional ("Add a password too"). The rule and its words are Settings' own (`lib/passwordSettings.ts`); `PASSWORD_NEEDED` and `PASSWORD_WEAK` are said at the field. It is sent as typed, never trimmed, and let go of once the school is made. Made but not signed in (409 `SCHOOL_READY_SIGN_IN`): the login page says to use the password or the email, by `choseAPassword`. Someone without one sets it on Get started, in Settings, or from an emailed link. `/reset-password` opens for signed-in people too, and says "Join …" only when its address has `invite=1`.
- **Suspended** (Observe → Schools): a 403 `SCHOOL_SUSPENDED` on a signed-in API call signs the person out to `/login?notice=suspended` (`services/sessionExpiry.ts`). Not on sign-in, sign-up and `/public/school-signup/` calls, which only show the server's words, nor on the web's AI routes, which refuse with a 403 (`lib/server/aiUsage.ts`; `services/aiClient.ts` signs out on 401 only).

## Plans and billing (2026-12-30)

What a self-serve school pays SchoolMule: 30 free days, a week to choose, then read-only until there is a plan. Not to be confused with `payments`, which is families paying a school. The API is `/api/billing`, open only while the backend's `BILLING` is `on`. Design: `docs/superpowers/specs/2026-12-30-billing-design.md` in the workspace.

- **The schools from before plans see nothing and ask for nothing** until the owner starts billing one (next point). Everything in the app goes by the session's `schoolBilling`, which is null for them and where plans are off. `billingPageShows` is the one test for the page, its menu entries (`{ billing }` in `PanelFeatures`) and the trial line's link.
- **`lib/billing.ts` is the only file with our prices**, on the website too (`lib/marketing/pricing.ts` writes the sentences). `/pricing` asks how many students a school has and shows one price (`marketing/PricePicker`, the owner's pick, 2027-01-02; the homepage keeps the three cards). Its days come from `lib/marketing/trialDates.ts`, which copies the backend's trial rules: change both together. Its list of features leaves out what is switched on school by school (Muley, the Media Library). The billing page draws the server's own `plans`; change `PLANS` and the backend's `services/billing/rules.js` together, and word a range from the plan's own numbers (`planRange`).
- **What a school pays now is only ever `charged`**, Stripe's own figure, on its page and in Observe. Our list, or a price the owner set since, is for a new subscription. It is before any discount, so `discountNote` always goes with it. No `charged`: show no price. The app shows no prices and no way to pay (store rules), so nothing the app copies may import `lib/billing.ts` or `lib/billingManage.ts`. The website's server pages use it, so it can't import a store or `apiClient`.
- **Agreed plans** (`ownerSet`, `lib/agreedPlan.ts`, web only): the owner starts billing a school from before plans in Observe → Schools, at a price agreed with it, with months that aren't billed and later changes. The school can't change or cancel it, and never sees our prices, a plan to choose, a discount or a free trial: its page has the terms in words (`termsInWords`, the same sentence the owner reads while typing them), and "talk to us". States `invited` (no card yet) and `payment_failed` restrict nothing and are for full administrators only; read-only is spoken of only when the server gives a day, which it does once the owner turns enforcement on. The first card is Stripe's form without a price in it, so what is charged and when is said beside it (`setUpWords`), and saving the card starts the plan (`saveNewCard`), also after a bank sent them back. Amounts are the server's. A tax is named only when the server names it (`taxLabel`), else "plus applicable taxes", so the owner and the school always read the same; with `nextCharge.totalCents` the whole charge is said, tax and all. What the server refuses is worded for schools that choose their plan, so `billingFailure` takes `ownerSet` and has words of its own for these (`AGREED`). In Observe, never "paid to" a day that is over, and nothing an earlier plan paid counts for one that was started again. A school the owner decided never to bill is "Mark as never billed", which keeps Start billing off. The owner's dialogs can't be closed while they save (`observe/schools/saving.ts`), so a refusal is always read. A comma in a price is only ever a thousands separator (`centsFromDollars`): "75,00" is refused, not 7,500.
- **The page has two addresses**: `/admin-panel/billing` in the menus, and `/billing` (`BILLING_WEB_PATH`) for coming in from outside: a bank, and the buttons in billing emails. Every `/admin-panel` address opens the SchoolMule app on a phone that has it, and nobody can pay there. Never add `/billing` to `apple-app-site-association` or to the app's intentFilters. Signed out, it goes through sign-in and comes back (`signInDetourFor`).
- **The page** (full admins, `components/billing/`): `billingSummary` says where the plan stands, then the plans to choose from (`PlanPicker`), or the plan's own sections: what is due, the plan, the card, invoices, details (`billingSections` says which). What its buttons say and why a press came to nothing is `lib/billingManage.ts`, web only like `lib/billing.ts`. Show a button only when the server's `can` says so, and take every amount from the server: nothing is added up here.
- **Nobody leaves SchoolMule to pay or to manage a plan** (owner, 2026-12-30). A card is typed into Stripe's own form, drawn in the page (`StripeForm`, `drawStripeForm`): never in a dialog, whose scrolling and layers fight Stripe's frames, and one at a time, which is all Stripe allows. Stripe.js is loaded from Stripe, and only then, by `loadStripeJs`: the package's own loader hands a load that hangs to the next try. Nothing is waited for longer than 20 seconds. Stripe says nothing when a frame is blocked or its secret is too old; it only never takes the form's height, so the form is doubted and left where it is. Try again always asks the server for a new secret. The form being done proves nothing: `confirmPaid` has the server ask Stripe, then waits ten seconds and says "being confirmed", then what is so. What was done (`doneWords`) is said only for as long as the server's answer agrees: the page is read again on every return to the tab, and somebody else can cancel in between. `?done=1` and `?card=1` are only for a bank that makes the form leave the page.
- **Changing the plan** shows the server's preview first and sends its amounts back; if they changed, the new ones are shown and asked about again (`newAmounts`). **An answer that never came isn't "nothing was done"** (the card, Pay now, changing, cancelling, keeping): `takeSurely` asks the server whether it was, and says that; only when nobody answers does the page say it can't tell. Coming back from a bank goes the same way (`surely.ts`, `backFromTheBank`): never say there is no card because an answer failed. Why a press came to nothing is said in its own part of the page, or at the top once that is gone.
- **A new card pays nothing by itself**: with something due, say what is still due and offer Pay now. **Before cancelling**, name a last day only from `cancelWouldEndOn`; without it, say "the end of the time already paid for".
- **No Content-Security-Policy is set anywhere on this site.** One that is added needs, for this page and `/pay`: script `https://js.stripe.com https://*.js.stripe.com https://checkout.stripe.com`, frame the same and `https://hooks.stripe.com`, connect `https://api.stripe.com https://checkout.stripe.com`, img `https://*.stripe.com` (tried in a browser). The pages are one app, so a policy for one address also covers whatever is opened from it. The page can't be cross-origin isolated.
- **A plan chosen in the free trial is charged when the trial ends** (`active` with `firstChargeOn`): the trial line stays, no banner. Never write that a plan starts the day they pay. Our own Cancel ends it at once, and the plans can be chosen again. One cancelled in Stripe's dashboard (`cancelledBeforeStart`) is still there, so no other can be chosen: the page offers Keep my plan, or Choose a different plan (`startOver`), and nothing says "Choose a plan".
- **Days**: a day somebody is told ("by", "ends", "works through") is the server's `lastDay`, a Toronto day the school works all of. Never work one out from an instant: `readOnlyFrom` is the midnight after it, and `currentPeriodEnd` moves on when Stripe sends an invoice, paid or not (in Observe, "paid to" is `paidTo` and needs `everPaid`).
- **The line above every page** (`SchoolNotice` in `UserShell`, words in `bannerFor`): a trial from 7 days left, the week after it, a cancelled plan's last 7 days (`ending`), a failed payment, read-only. Full admins get the way to fix it, other staff "Ask your school's administrator", families only the read-only one. `globals.css` moves it clear of the bar and the sidebar (`data-shell-bar`, `data-shell-sidebar`); a page exactly as tall as the window takes `--shell-notice` off its height.
- **Read-only**: a 402 `SCHOOL_READ_ONLY` signs nobody out (`services/schoolReadOnly.ts`): one notice, and the session is read again so the line appears. Everyone gets the one sentence `READ_ONLY_MESSAGE` (`lib/readOnly.ts`), which the notification store shows once while it is on screen. A read-only school's sign-up page, public forms and shop are closed and its AI is off: asking one answers 429 `AI_LIMIT_SCHOOL_PAUSED` with a sentence about the AI. Every AI button takes its words from `lib/aiFailure.ts` (`refusedBy`, `aiFailure`), which shows the server's sentence for any `AI_LIMIT_` code, as a plain notice without "Try again" for this one. A new raw `fetch` that posts must pass its failure to `handleSessionFailure` (or call `noteReadOnly`) and take its message from `refusalText`.
A save that goes through while the session says read-only has it read again (`noteSaved`), so an open page loses the line soon after the school pays. Nobody is asked to check in there (`unavailable` on the check-in day).
- **Observe → Schools → Plan**: each school's state, and for self-serve ones Extend trial, a monthly price of its own, never paying, and Forget Stripe customer, which asks for the school's code (`SchoolBillingModal`).
- **Public copy** promises only what is built. Never suggest the free days need a card.

## Adding people (2027-01-02)

One window adds everybody: `components/adminUsers/addPeople/AddPeopleModal.tsx`, rules in `lib/addPeople.ts` (the app has a copy). Users → Add people (`?add=staff|parents`), Parent Relations → Add parents (and Add parent on a child, which starts with that child), and Get started → Invite people.

- **Several at once**, staff or parents. A parent is added with their children in the same step. Without an email they are only a contact on the child. Someone who has an account already is linked, not refused, when the names can be the same person.
- **From the student files** (`ParentsOnFile`, `GET /admin/users/parents-on-file`): every parent whose email is on a file and who has no account on that child, invited ten at a time. The server works out the children; the page only sends addresses.
- **What was sent stays said.** Whoever went out moves to the done list, whoever didn't stays on the form with the reason, and a lost connection never reads as "not added".
- `UserFormModal` only edits. "Link an account" on Parent Relations is for somebody who has one.
- **Student accounts → Invite all N who are ready** (`readyToInvite` in `lib/studentAccounts.ts`).
- **A new class starts on the current term** (`lib/defaultTerm.ts`), and an empty Stream asks for students and a first assessment (`lib/classFirstSteps.ts`). `/start` asks how the year is split (2 terms chosen already); the server makes the terms.

## Export students (2027-01-02)

Students → Export (Active and Archived): the students the list shows, search and grade applied, as Excel or CSV with the columns the person ticks. `components/student/export/StudentExportModal.tsx`, rules and words in `lib/studentExport.ts` (the app has a copy).

- **Its own permission, `students.export`**: administrators have it, teachers don't (they hold `students`), and a school can add it to any role. Never offer it by `students`: a copy of every family's contact details is more than opening one file.
- **The server owns the columns** (`schoolmule-backend/services/students/exportStudents.js` `COLUMNS`, then the school's own fields as `custom:<fieldId>`). `GET /students/export/columns` answers only what this person may have (the student's email needs `users`), and the file is made from the same list. A new column on a student goes there once.
- **Medical notes and health card numbers are `private`**: never ticked by default and never remembered (`startingColumns`). The other ticks are kept per person on the device (`sm.studentExport:<userId>`).
- An account's own phone is never in the file, only the number the school typed for a guardian.
- All or nothing: a student who is gone since the page loaded answers 409. Each export is in `audit_log` (`student.export`) with its columns and how many students, never a value. A read-only school may still export.

## Bring in your lists (2026-12-29)

A full admin drops in the school's own spreadsheets (students, staff, parents, classes); the server says what it understood, they correct it, check it, bring it in, and can undo it for 30 days. The API is `/api/list-import`, open only while the backend's `LIST_IMPORT` is `on`.

- **Pages**: `/admin-panel/import` (the drop zone and every import so far) and `/admin-panel/import/<batch>` (What we found, Check, Done; `components/listImport/ImportFlow.tsx`). The step comes from the import's status, so a refresh or a link lands in the right place. Get started shows the same `ListDropZone`.
- **One kind at a time, in a dialog** (2027-01-02, `components/listImport/ImportDialog.tsx`, words and rules in `lib/oneKindImport.ts`): the same import for one file, over the page it belongs to: Choose a file, Match columns, Review. Students (`/students?import=1`, and a button on Student accounts), staff and parents (`/admin-panel/users?import=staff|parents`), classes (`/classes?import=1`). Full admins, where the server has it on. Sheets of another kind start as Leave out and can be put back; when none reads like this kind one is taken at the person's word, with a warning. Each step's heading has its own `key`, or React keeps the old one and the step opens scrolled down. Closing it throws the draft away, and asks first only when something was corrected. It is in "Your imports" like any other. The page and the dialog share their state (`useImport`) and their lists of problems (`CheckProblems`, `DoneProblems`): change them there, for both. E2E: `e2e/import-students.spec.ts`, `e2e/add-people.spec.ts` and `e2e/list-import.spec.ts`.
- **Parents are matched strictly**, because a link shows a child's marks: a child must be exactly one student, an address on the account of somebody with quite another name is left out (`EMAIL_HELD_BY_OTHER`), and a parent the office took off a child is never put back by a list (`PARENT_TAKEN_OFF`). Each says why. Don't loosen one without the others (backend `services/listImport/planParents.js`, `services/guardians/sameName.js`).
- **Off**: `GET /list-import` answers `{ enabled: false }`, or 404 from an older server; `listImports()` makes both the same and reports neither (`expected: [404]` on `apiClient`). The Admin Panel's lists take `{ listImport }` (`hooks/useListImportOn`); a `feature` tool is listed only once the server has said it is on.
- **One list of fields and problem codes**: `lib/listImport.ts` (`FIELDS`, `PROBLEM_CODES`) mirrors `services/listImport` in the backend. Change both together. A code the page doesn't know shows the server's `message`.
- **Corrections** save by themselves and send only what changed, in the order it was changed (`useSheetEdits`; the rules and the save loop are `lib/listImportSaves.ts`, tested without a page): a column or value left out stays as it is. A field comes from one column, except the ones that are put together (`JOINED`); picking it for another column makes the first let go. A change the server refuses is dropped and the sheet is read again; an answer never replaces a newer change.
- **Only what was checked comes in.** A check answers a `checkToken` that stands for everything it said, and `apply` needs it. When the lists or the school changed since, the server answers 409 `CHECK_AGAIN`, or `NOT_READY` with what stops the whole import now, which the page shows (`checkIsOld`): "Check again" reads the import again, checks, and says what is different (`checkChanges`), which may be only who gets a class (`classPlan`) or who is new. Check names everyone who is new before anything is made (`NewPeople`), so a school with records sees who would come in twice. The cards are locked while a check runs.
- **It never changes a student who is here** (owner, 2026-12-29: "fill in blanks" was taken out). A row that is only probably somebody here isn't brought in and says so (`ALREADY_HERE_UNSURE`, counted as already here, not as left out).
- **Problems**: `rowComesIn: false` leaves the row out, `true` brings it in without that value (or, for `WHO_IS_WHO` codes, with a doubt about which student it is); neither holds up the rest. Only `BLOCKING_CODES`, or nothing new, stop the import (`importBlocker`). A problem with `row: null` is about a whole sheet and doesn't have to block (`ROWS_WITHOUT_MAPPED_DATA`, `ENCODING_UNSURE`; the second is also in the sheet's `notes`, for its card): go by the server's `ready`. The server lists 200 problems and counts them all (`problemCounts`, `problemTotals`). Four of the lists are drawn under "Bring them in", so the line above the button names each with its count and a link (`lookToo`), also when none of its rows are among the 200. Done draws the same lists from what the server keeps of the check (`summary.leftOut.problems`, `makeSure` and `withoutValue`, the first 200 of each for 30 days, with `problemCounts` for how many there were: `doneProblems`). A code the page has no list for goes under "Other notes", never under the values left blank. What to do about each code is `problemAdvice`: never send someone to their file for something the page can fix.
- **Text from the files**: draw a name or value in `<bdi>`, and a sentence that quotes one with `Said`, so an Arabic name doesn't turn the line around. A heading goes through `columnName` (80 characters; `columnTitle` has the rest). `sectionInGrade` in `lib/listImport.ts` mirrors the backend's `readGrade`: change both together.
- **What goes to OpenAI**: the file's name, each sheet's name and number of rows, its headings and its first rows, as typed (owner, 2026-12-29). The drop box (`ListDropZone`, on both pages) says so before anything is sent, once, and links to the privacy policy's AI section (`AI_PRIVACY_PATH`). If what is sent changes, change both, and the date in `privacy/page.tsx` and `PAGE_UPDATED`.
- Never show how a sheet was understood (`kindSource`), and never draw more than the first five rows (`sampleOf`).

## High school, Grades 9 to 12 (2027-01-02)

Credits, locked final marks, a permanent record, both Ontario report card layouts and the Ontario Student Transcript. Off until a school turns it on itself (School Settings → High school grades, `school_setup`), and any school can. A JK to 8 school sees and does nothing new. Design: `docs/superpowers/specs/2026-12-31-high-school-design.md` in the workspace; the Ministry's rules with their sources: `docs/research/2026-12-31-high-school-scoping.md`.

- **On or off**: the session's `highSchool` (`{ topGrade, credits }`, null when off), read only through `useSchoolGrades()`. Every list of grades offered to a person comes from its `options`, never from `lib/grades.ts` directly. Backend: `services/secondary/settings.js`, one `school_secondary_settings` row per school. Turning it off is refused while there are students in the grades it would hide.
- **Two kinds of school**: one the Ministry lets grant credits (`school_credit_authority`, periods set in Observe → Schools, asked for in School Settings) and any other, whose courses have marks and no credit, no diploma and no transcript. The server decides by the day a course ends. A period that locked credits rely on can't be taken away.
- **Courses** (`/admin-panel/courses`, table `courses`; `school_setup` or `classes.manage`): a Ministry code (`services/secondary/ministry.js` reads any code and fills in the rest) or the school's own. A class of a course takes its grade, its span (semester or full year) and how its mark is made up (`services/secondary/recipe.js`; the parts are assessments with a `course_part`): since September 2026, 65/20/15 in Grades 9 and 10 and 65/25/10 in 11 and 12, attendance and participation counted. Those weights are the course's, so the class's own category editor is closed (`isCourseGradebook`).
- **Terms of its own** (`terms.high_school`, true for Grades 9 to 12 only; a school with none marked uses its terms for every grade): a school may run Term 1 and 2 for JK to 8 and Semester 1 and 2 for 9 to 12. Each kind has its own active one. Never look for "the active term" without a grade: `lib/terms.ts` (`activeTermFor`, `termsForGrade`) and `services/secondary/terms.js`.
- **Course marks** (`/admin-panel/course-marks`, `high_school_records`; teachers: the class's Grades → Report card marks): one sheet per class and reporting period. Open (with the teacher, following the gradebook until a mark is typed), submitted (with the office), locked. Locking a final writes the student's course and credit. A locked mark changes only through a correction with a reason; the database itself refuses anything else (`SM409`, answered as a 409). Once a sheet was handed in, the class keeps its course and its term, and the period its roles. Somebody who joins after the lock is added by the office (`POST …/late`), one at a time.
- **The record** (`secondary_records`, the student profile's High school tab): one per student, for good, over the yearly student rows (`secondary_record_students`). Rows join by themselves only through `previous_student_id`, or when the education number, name and birth date all agree. Anything less is asked ("Is this the same student?"), because joining can't be undone.
- **Credits and the diploma** (`services/secondary/diploma.js`): which rules apply goes by the year they started Grade 9 (2024 changed them). SchoolMule places each course where it helps most. The office can choose, and a course that doesn't meet a requirement by itself (`fits`) counts there only as a substitution, three at most. A repeated course counts once, with the better mark.
- **Report cards** (`/report-cards?level=high`): the reporting period's name is the `term` in `report_cards`. Only locked marks print; a student with a class still open is refused, naming it. Two built-in templates: the provincial layout (only with credits) and a plain one a school can redesign. No principal's signature is ever printed on the provincial one: the Ministry doesn't allow a stamp or a printed signature. The median counts everyone in the class, so "left out of class stats" is deliberately ignored there. Grades 9 to 12 have no progress report.
- **Transcript** (`services/secondary/transcript*.js`): one fixed layout nobody can redesign, printed onto the Ministry's own blank form, and a clearly marked unofficial copy. Each one issued is kept as it was. None is issued while something is missing or a second record may exist.
- **Families** (`families_see` in School Settings): a final mark and its credit show once the report card that has it was emailed (`emailed`, the default; a mark corrected since waits for the new one), as soon as it is locked (`locked`), or never. `services/secondary/family.js` is the one place that decides. A parent needs a link to the child's current row.
- **Not built**: student timetables, OnSIS, mature-student rules, SHSM, French forms, non-credit "K" courses.
- Migrations, in order: `high_school_01_grades.sql` (alone, outside a transaction) to `high_school_05_terms.sql`. Running 03 again puts back an older function: run 05 after it. Made-up school for testing: `scripts/seed/playground/highSchool.js` in the backend.

## Grading (2027-01-02)

How a school grades, set by itself in Admin Panel → Grading (`/admin-panel/grading`, `school_setup`): for each of Grades 1 to 8 whether the report card and the family pages show a percentage, a letter or both; the letters and where each starts; what a mark below a pass and a subject with no marks print; and what JK and SK teachers rate a skill with, per report. Design: `docs/superpowers/specs/2027-01-02-grading-page-design.md` in the workspace.

- **One set of rules**: `src/reportkit/grading.ts`, used by the web, by the backend through the reportkit bundle (`npm run sync:reportkit`, commit both) and copied by the app. Never write a cut-off such as 80, a letter or a rating code anywhere else: `letterFor`, `reportMark` (report cards), `onlineMark` (families), `ratingOptions` (JK and SK). The page's own rules and words are `lib/gradingPage.ts`; what a K teacher picks from is `lib/skillRatings.ts`.
- **Rounding**: a mark is rounded to a whole percent and then gets its letter (89.6 is 90). "Below a pass" looks at the exact mark (49.6 is below 50). So never round before asking for a letter.
- **A letter stores only where it starts**, so there are no gaps. Letters and ratings have ids: a renamed code takes the ratings already given with it, which means an id must never be handed to another letter or rating.
- **One record per school and school year** (`school_grading`, `school_year_id` null for the one a school started with). A year without its own uses the year before it. `GET /api/grading` for anybody signed in but students; the active year's is in the session (`schoolGrading`). Read it with `useSchoolGrading()`, and show a family's mark with `useFamilyMark(grade)`. Any new place that shows a family a percentage must use it, emails and Muley's parent tools too (`familyMark` in `schoolmule-backend/services/grading/grading.js`).
- **Ratings in use**: taking away a code teachers have given is refused (409 `RATINGS_IN_USE`, `data.orphans`) until each is told what it becomes; the ratings and the grading change in one transaction. JK and SK saves refuse a rating that isn't on the scale (400 `RATING_NOT_ON_SCALE`).
- **Report designs follow the page** unless a design says otherwise (`marks.own`, "Use different marks on this design"). `withGrading(doc, grading)` puts the school's marks and JK/SK ratings in as it prints; they are never saved in the design. A school that changed its grading never gets the older report layouts as a stand-in when the engine fails: the error is shown.
- **Not changed by it**: teachers' gradebooks (always percentages and scores), Grades 9 to 12 (always percentages), and E, G, S and N for work habits, behaviour and learning skills.
- Every school from before this page was given exactly what it printed until then (`school_grading_migration.sql`).

## Custom Types (Enums)

- **school**: Enum for different schools
- **GRADE**: Enum for grade levels (JK, SK, 1-12; 9 to 12 only mean something where high school is on)
- **role**: User roles (teacher, admin, etc.)
- **attendance_status**: Attendance statuses (present, absent, late, etc.)

## Frontend Structure

### Services Layer
- API clients for each domain (authService, classService, etc.)
- Type definitions in `services/types/`

### State Management
- Zustand stores for user state and notifications

## Development Commands
- `npm run dev`: Start development server
- `npm run lint`: Code linting
- `npm run build`: Production build

## Backend Architecture

### Technology Stack
- **Framework**: Express.js with Node.js
- **Database**: PostgreSQL via Supabase
- **Authentication**: JWT tokens, bcrypt for passwords
- **Security**: Rate limiting, CORS, request validation
- **Utilities**: Puppeteer for PDFs, Resend for emails, ExcelJS for exports

### API Structure
```
/api/auth          - Authentication (login, signup, password reset)
/api/users         - User management  
/api/students      - Student CRUD operations
/api/classes       - Class management
/api/assessments   - Assessment definitions
/api/studentAssessments - Individual student scores
/api/attendance    - Class and general attendance
/api/report-cards  - Report card generation
/api/dashboard     - Dashboard data aggregation
/api/teachers      - Teacher-specific operations
```

### Key Features
- **Middleware**: Authentication verification for protected routes
- **Logging**: Structured logging with Pino
- **PDF Generation**: Puppeteer for report cards
- **Email**: Resend service for notifications
- **Validation**: Express-validator for input validation
- **Rate Limiting**: 1000 requests per minute

## Memory Persistence
**IMPORTANT**: Claude Code doesn't retain information between sessions. This `CLAUDE.md` file serves as persistent memory. Always reference this file when working on the School Mule system.

## Dual-Role Accounts (staff who are also parents)

One account per person. A TEACHER or ADMIN row linked to a current-year student through `parent_students.parent_id` also holds the PARENT view. Eligibility is derived from those links (`utils/sessionContext.getRolesForUser`), never stored.

- **Token claims**: `role` is the active view and is what every guard and routing rule reads; `baseRole` is the database role; `roles` lists every view the account holds. Sign-in always starts in the database role.
- **Switching**: `POST /api/auth/view { view }` re-checks eligibility and reissues the 7-day token. The frontend (`services/viewSwitch.ts`) swaps the token, clears parent-only and messaging stores, keeps the school-year selection, and hard-reloads into `/parent/dashboard` or `/dashboard` (same hygiene as admin impersonation).
- **`/auth/me`** keeps the active view on a reissue as long as it is still held; when the last link disappears the user falls back to the database role.
- **UI**: the view switch is in the sidebar's account menu (`components/sidebar/AccountMenu.tsx`: press your name at the bottom). Shown during an admin "view as" preview too, exactly as the teacher sees it.
- **Admin preview**: `POST /api/admin/users/:id/impersonate { view? }` opens a dual-role teacher in either portal (`lib/previewViews.ts` decides which buttons the user modal offers). The preview token keeps `impersonator`, so it stays read-only. Switching views inside a preview (`services/viewSwitch.ts`) can't use `/auth/view` (preview tokens are refused on every POST); it re-calls the impersonate endpoint with the other view, sent with the parked admin token, and keeps the original `startedAt`.
- **Rules**: in parent view a user never messages themself (`taughtByViewer` on parent grades hides "Ask the teacher"; the API refuses the thread). The admin link picker lists staff accounts too, marked as such.

## Two-step sign-in (2027-01-02)

A 6-digit code after the password, on a device SchoolMule doesn't know. Off for everybody until a person turns it on (Settings, staff and parents) or their school asks for it (School Settings → Signing in: nobody, administrators, all staff; full administrators). Design: `docs/superpowers/specs/2027-01-02-two-step-sign-in-design.md` in the workspace.

- **Every way to open a session goes through `openSession`** (`schoolmule-backend/controllers/auth.controller.js`) and says how the person proved who they are: `proof: 'password' | 'email_link'` may still need a code, leaving it out means it doesn't (Google, Apple, a card, an invite, a code just typed). A new way to sign in must choose on purpose.
- **`POST /auth/login` answers a session or `{ twoStep }`** (`asksForCode` in `lib/twoStep.ts`). The client sends `twoStep: true` to say it can ask; without it the server refuses (`TWO_STEP_UPDATE`), which is how an app from before this behaves. `signInWithCode` then opens the session.
- **The code** is emailed (ten minutes, five tries, 20 wrong codes an hour), or comes from an authenticator app with ten recovery codes, shown once. Only keyed hashes are stored; an app's key is encrypted with `TWO_STEP_ENC_KEY`, and without that variable the app isn't offered. No email sent means nobody gets in; `TWO_STEP_SIGN_IN=off` on the server stops asking everywhere.
- **Remembered devices** (30 days, never ticked already): `lib/twoStepDevices.ts` keeps the secrets, which open nothing without the password. A new password forgets them all, and so must any new way to set one (`forgetDevices`).
- **Every change asks for a code first** (`components/twoStep/TwoStepDialog.tsx`), except forgetting a device. While the school asks, a person can change the method but not turn it off.
- **A lost phone**: a recovery code, or a full administrator removes the app on Users (`RemoveApp`). The person is emailed.
- Students and people still waiting to be let in are never asked. Migration: `two_step_sign_in_migration.sql`.

## Admins who also teach (2026-12-07)

One account, one role. An ADMIN with `users.also_teaches` (Admin Panel → Users → Add/Edit user → "Also teaches") is **teaching staff** like every TEACHER: offered as a class lead, co-teacher and homeroom teacher, counted as a teacher, and given the teacher's own pages beside the school-wide ones. Teaching staff grants no permission; permissions stay with RBAC.

- **One rule, everywhere**: SQL `TEACHING_STAFF(u)` (`schoolmule-backend/queries/teachingStaff.js`), JS `isTeachingStaffRow` / `isTeachingStaffOfSchool` (`services/access/teaching.js`), the session claim `isTeachingStaff`, and the client's `isTeachingStaff(user)` / `AccessInfo.teachingStaff` (`lib/permissions.ts`). Never test `role === 'TEACHER'` to mean "teaches"; use these.
- **The switch**: turning it off is refused (409, `data.blockers`) while they still lead, co-teach or homeroom in the active year. Making a teacher an admin keeps it on; making an admin a teacher clears it. Class and homeroom writes (create, edit, import) only accept teaching staff of the school.
- **Their pages**: the dashboard shows their own day and My classes (`GET /analytics/classes-health?scope=mine`) above the school's; `/my-schedule` is theirs (`useMyScheduleStore` is always personal, `useSchoolScheduleStore` always the school's); Classes has a My classes button. The inbox's "My threads / Whole school" switch (`lib/inboxScope.ts`, `?scope=mine` on `GET /messaging/conversations`, the same threads the badge counts) is for every `messages.all` holder: teaching staff open on My threads, everyone else on the whole school.
- **Parents**: the New message picker lists an admin who teaches the child among the teachers; only someone listed for their title alone is under School office (`office` on each target).

## Staff Directory (2026-12-01)

What families see under Staff Directory in the parent portal (and staff on the dashboard), managed in Admin Panel → People → Staff Directory (`/admin-panel/staff-directory`, needs `users`, like the API's writes).

- **Linked entries**: `staff.user_id` points an entry at a teacher or admin account. A linked entry's name (with the salutation, `PERSON_NAME`), email, this year's classes (lead or co-teacher, the school's *active* year, archived classes left out, as "Grade 4 Math" / "SK Arabic") and homeroom are read live on every `GET /api/staff` (`queries/staff.queries.js` + `services/staffDirectory.js`). The office keeps only the role (NULL = automatic: the account's `staff_title`, else "Administrator" for an admin, "Grade 4 Teacher" for one homeroom, else "Teacher"), phone, preferred contact and hours. The account's own `users.phone` is never shown (office-only). The stored name/email/assignments/homeroom are only a snapshot from the last link or unlink.
- **API**: `GET /api/staff/accounts` (accounts with what their entry would show, `linkedStaffId`, and `emailStaffId` for a typed-in entry with the same email), `POST /api/staff/sync { add: [userId], link: [{ staffId, userId }] }`, `POST /api/staff { userId }`, `PATCH /api/staff/:id { userId }` to link or `{ userId: null }` to unlink. PATCH changes only the fields the body names and `''` clears one; on a linked entry the account fields are ignored and a role equal to the automatic one goes back to automatic.
- **Archived accounts**: their linked entries are hidden from everyone but `users` holders, who see them marked (`accountInactive`) to unlink or delete.
- **Who can see it**: `staff_directory_settings` (one row per school, no row = families see it). Admin Panel → Staff Directory → "Families and staff" / "Staff only" (`PUT /api/staff/settings { visibleToFamilies }`, needs `users`; `GET /api/staff/settings` for every role). Staff only: `GET /api/staff` and `/:id` answer 403 `DIRECTORY_HIDDEN` to a family view (a parent, or staff in their parent view), the parent menu (web Sidebar, app SideNav and More tab, via `store/useStaffDirectoryStore`) leaves Staff Directory out, `/parent/staff` points at Messages, and Muley's guide never sends a parent there. Students never had it (the student API fence).
- **UI**: `components/staff/` (StaffList with Sync with staff accounts and the "teachers not in the directory yet" nudge, the Add modal's From a staff account / Without an account, the Edit modal's Unlink, `sync/StaffSyncModal`); pure rules in `lib/staffDirectory.ts` (the app copies it). Sync ticks everyone who teaches (teachers, and admins who also teach) and email links, never office-only admins.

## Look and layout (2026-12-29)

SchoolMule's own look: Outfit titles, teal, white pages and a white sidebar, and one bright colour for each part of the app. The owner found the grey version boring.

- **Colours** are tokens in `globals.css`: `accent`, `accent-strong`, `accent-soft`, `fill` (a quiet button), `line` (a hairline). Parents keep amber, students indigo; violet means AI or a modified mark, red a problem. Marks, names and tables stay on white. No coloured side stripes, no labels in capitals.
- **Each part of the app has its colour and icon**, listed once in `components/shell/areas.tsx` (`AREAS`, by path; a new page with its own row in the sidebar needs an entry, and so does a second address of a page: `/billing`). `data-tone` sets `--tone`, `--tone-tint` and `--tone-ink`; `PageTone` puts the open page's on `<html>`, where the title row (`.page-band`), the picked `FilterChips` and the phone's bar read it. The sidebar shows it on the icon's tile (`AreaTile`) and the open row.
- **No top bar from `lg` up.** At the top of the sidebar (`.side-head`, the student portal's too) SchoolMule's own logo (`branding/SchoolMuleHome`, the way home) stands on a soft blue-to-mint band, and the school and year (`SchoolMenu`) sit on a white card that rests half over the band's edge. The mule keeps clear space and never touches the card (the owner's pick, 2026-12-29; never move the logo to the bottom). What stands under the card, like a new school's free trial line (`data-side-trial`), adds its height to `--card-rest`, or the band runs down past the card. The account (`AccountMenu`) is at the bottom. The mule never stands without the word SchoolMule beside it: alone it looks like Muley. A phone keeps a bar and a drawer.
- **Every page starts with `PageHeader`** (`components/shell/PageHeader.tsx`): title, a short fact beside it, then other actions, Ask Muley and the one main button. It sticks, and sets `--page-bar` on its parent, so anything sticky below it uses `top-page-bar`; it must be a direct child of the page's tall container. Page bodies use `PAGE`, `PAGE_BODY` and `PAGE_LEAD`.
- **The way back** is `shell/HeaderBack` everywhere: a 40 px grey button with an arrow and the page's name, first in the title row (`PageHeader`'s `back`; the arrow alone on a phone), or `inBody` where it stands above the content. Never a small text link (the owner found those far too small, 2026-12-29).
- **Gradebook rows** are 58 px with 36 px score boxes, or 36 px in Compact rows (the owner's pick: 46 px was too tight).
- **Shared pieces**: `shell/PageSection` (a heading over hairline rows), `shell/ClosedNotice`, and `shared/` `Segmented` (a few views of one thing), `FilterChips`, `SearchField`, `DayStepper`, `GroupHeading`. Modals go through `modalKit`.
- **Homes**: a teacher's starts with Needs you (`lib/needsYou.ts`), a parent's with New grades.

## Development Conventions

- **Every web change ships to the mobile app too.** When you change a page, component, flow, or a file the app copies (`src/services`, `src/store`, `src/lib`, `src/hooks`), make the same change in `../schoolmule-mobile` in the same session, following `../schoolmule-mobile/docs/PORTING.md`, and move the synced sha in `../schoolmule-mobile/STATUS.md`. Only marketing pages and desktop-only tools the app links out to are exempt. If the app part can't be finished, say so and add it to STATUS.md's next steps.
- **Every feature must support full CRUD in the UI, not just creation.** Whenever a new entity is added (rules, blocks, teachers, courses, etc.), the frontend must allow creating, editing, AND deleting it from the start — backend PATCH/DELETE endpoints alone are not enough; wire them into the UI in the same change. Never ship a list of items the user can add but not modify.

## Notes for Future Development
- Backend project located at: `/mnt/c/Users/husse/OneDrive/Desktop/Github/schoolmule-backend`
- Database uses UUIDs for all primary keys
- Foreign key relationships maintain referential integrity with CASCADE deletes where appropriate
- Backend uses structured MVC pattern: routes → controllers → queries → database