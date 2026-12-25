# Paradise Task Tracker, product requirements

## Concept

One internal place for PT Paradise Perkasa to track work, log hours and keep
company documentation, on our own server. It is a fork of Plane Community
Edition (AGPL-3.0). [`README.md`](README.md) describes how each custom part
works, and [`CHANGELOG.md`](CHANGELOG.md) is the release history.

## Users and positions

Positions are ordered by level. Higher levels supervise lower ones inside the
places they hold.

| Level | Position          | Placed in               |
| ----- | ----------------- | ----------------------- |
| 10    | Staff             | departments             |
| 12    | Leader            | departments             |
| 20    | Supervisor        | departments             |
| 25    | Assistant manager | departments             |
| 30    | Manager           | departments, divisions  |
| 33    | Branch Manager    | a branch                |
| 35    | Secretary         | whole organization view |
| 40    | Director          | whole organization      |

## Features built on top of Plane

- Time logging on work items.
- Personal and project settings managed from God Mode.
- God Mode default password for new and never-changed accounts, and a read-only "View as member" session for Super Admins.
- Company wiki with per-folder edit control and nested pages.
- Division dashboard, KPI pages, audit logs, initiatives.
- Progress report per person, grouped by Claude, exported to Excel.
- Create work items with AI: type a request or paste a list, review and edit up
  to 25 proposed items, then save them as drafts or create them.
- Work approvals by position level, with God Mode work rules.
- Notifications per person (inbox and email), twice-daily digest.
- Swipe or close every pop-up notification; swipe an Inbox row to archive it, with Undo.
- Chat with system channels for announcements and the changelog.
- Announcements page with a Markdown editor.
- One email design with a preview page in God Mode.
- Passwordless sign-in: passkeys, authenticator app codes, QR sign-in from a
  signed-in phone, and recovery codes (`paradise/MASUK.md`).

## Unreleased: passwordless sign-in

- People sign in without a password or an email code, with a passkey
  (fingerprint, face, device PIN, security key), a 6-digit authenticator code,
  or by approving a QR on the computer from a phone that is already signed in.
- Every new method works for apps that sign in through Space OIDC, ending in
  the same session and `next_path` check as the password form.
- Passkeys are discoverable and always verify the user. Their address (RP ID
  and origin) comes from God Mode or `WEB_URL`, and an IP address or plain http
  is refused. A page opened on another address points to the right one.
- Authenticator codes: 30 s, 6 digits, SHA1, current or previous step, each step
  once, 5 wrong per 15 minutes and 20 per day per account, secret encrypted.
- QR: 120 s request, 256-bit token, second secret only in the requesting
  browser's cookie, number matching against three choices, passkey confirmation
  when the person has one, redeemed once within 60 s, every decision audited.
- No app-level PIN. The device PIN works through passkeys instead.
- Ten hashed single-use recovery codes come with the first strong method and
  go with the last one.
- Settings > Security lists the methods with when they were last used. Changes
  need a sign-in or a confirmation in the last 10 minutes, and email the owner.
- God Mode has a switch per method, the passkey address, and a per-member view
  and reset (audit log, email, sessions ended). The sign-in screen hides methods
  that are off.

## Requirements added in 2.25.0

- Fill with AI in the work item dialog fills only empty fields from the title
  and description, never the title, state, department or parent, and can be
  undone in one step. Ask AI and "I'm feeling lucky" are removed.
- A department's members are reachable from the work items header and the
  sidebar menu without opening settings.
- New divisions and departments get an emoji from their name or code.
  Divisions store it in `Divisi.emoji`. Existing empty icons are backfilled,
  chosen icons are kept.
- God Mode edits a member's full name and display name separately.
- Each person can choose an accent hue, density, text size, corner style,
  canvas pattern and start page in Profile > Preferences, next to the existing
  color scheme, font and motion. All of them live in `Profile.theme` (no
  schema change). The factory default of each writes nothing to the page, so
  an untouched account looks exactly as before. Button labels and accent text
  (links, accent text on the canvas, surfaces and layers) must stay at 4.5:1 or
  better for every hue, light and dark; the web test measures this from the real
  CSS tokens. The hue is a whole number from 0 to 359 in the web and the API
  alike (`210.0` counts); both tests read `apps/api/plane/tests/data/rona_kasus.json`.
- One registry (`TAMPILAN` in `packages/types/src/tampilan.ts`) holds every
  appearance key, its allowed values, default and page attribute. The API
  mirrors it in `GAYA_SAH`/`GAYA_PABRIK` (`plane/utils/bawaan_member.py`) and a
  web test fails when the two drift. God Mode sets the office default for
  every key. The server drops unknown values on save.
- Workspace sidebar menus can be hidden per person in Customize navigation.
  Existing sidebars keep every menu on deploy (migration `0199`).
- Paradise Plaza, a separate service, reads people and work items and logs
  focus time through `/api/internal/plaza/` (Contract 2 in
  `paradise/PLAZA.md`). Requests are signed with HMAC-SHA256 over method, path
  with query, timestamp and body hash, accepted within 300 seconds and only
  once. People are identified by the OIDC `sub` (`str(User.id)`). The key is
  set in God Mode > Integrations > Paradise Plaza; while it is off, the routes
  answer 404. Work logs from Plaza go through the Log time validation and are
  idempotent on person, item and start time.
- Kata Pipa's answer list is edited only in God Mode > Integrations > Paradise
  Plaza. Space's API calls Plaza server-side with a 60 second admin token for
  the acting instance admin; the Plaza app has no screen for the spoilers.
- Plaza Wrapped (the year in review) reads one person's yearly work numbers from
  `GET /api/internal/plaza/users/<sub>/work-year/?year=` (items created, assigned
  and completed, status breakdown, approvals, rhythm, division and department
  rank). Shape in `paradise/PLAZA.md`.
- Plaza lives inside Space, not on its own domain. The proxy routes `/plaza/*`
  and `/@<handle>` to the Plaza server named in `PLAZA_UPSTREAM`, path
  unchanged, and answers 404 on both while the variable is empty. The Plaza UI
  is a workspace package (`packages/plaza-ui`, with its schemas in
  `packages/plaza-contracts`) copied from the Plaza repo by
  `pnpm plaza:sync <ref>`, which drops `devDependencies` and `scripts` and
  records the commit in `PLAZA_REF`, so Space
  builds never need the Plaza repo.
- Staff sign in to Plaza with their Space session (Contract 4).
  `GET /api/plaza/token/` returns a 10-minute RS256 JWT signed with the OIDC
  key (same `kid`, verifiable through the published JWKS) with `iss`,
  `aud: plaza`, `sub`, `role`, `iat`, `exp` and `jti`. Only active workspace
  members get one. A "View as" session gets the viewed member's `sub` plus
  `view_as: true`, and Plaza refuses writes for it. The role comes from the
  Plaza app's role assignment in God Mode; unknown roles become `member` and
  `none` is refused. The endpoint is 404 while the Plaza integration is off,
  never cached, and limited to 30 tokens a minute per account.
- Plaza is part of Space's UI, not a separate app. Space web mounts
  `PlazaApp` from `@plaza/ui` on `/:workspaceSlug/plaza/*`, lazy-loaded, inside
  Space's own header and content area. The sidebar shows a foldable Plaza
  group built from `plazaNav`, because Plaza pages have no navigation of their
  own. One token source per tab (`apps/web/core/lib/plaza-token.ts`) reuses a
  token until 60 seconds before it expires, measured on the server's
  `iat`/`exp` so a wrong browser clock cannot cause a token per request, and
  shares one request between callers. When the token endpoint answers 404 or
  403 `no_access`/`inactive_member`, the sidebar group is hidden and the page
  shows an empty state that says why; any other failure keeps the group and
  offers a retry.
- The member profile card shows the person's Plaza standing (Contract 3): up
  to three pinned badges, streak, flange class, a View profile link into
  Plaza and a Public page link when published. It reads
  `GET /plaza/api/public/users/<Space user id>/card` when the card opens,
  caches per person for 60 seconds, and hides without a message when Plaza is
  unavailable to the viewer or the card 404s or fails
  (`apps/web/core/lib/plaza-card.ts`).

## Requirements added in 2.24.0

- A finished (locked) work item can be a parent or a sub-item. New work can
  point at the finished item it follows on from instead of duplicating it. The
  finished item's own fields stay locked.
- A parent and its sub-item can sit in different departments of the same
  division. The person linking them must be an active member of both. Linking
  across divisions is refused.
- The parent picker and "add existing sub-item" search the whole division.
- Assignees bubbling up from a sub-item (KEP-98) skip finished parents and
  people who are not members of the parent's department.

## Requirements added in 2.22.0

- Pinning a department (sidebar menu, "Add to favorites") works again.
- Director home lists show only work the director created or work assigned to manager level and above.
- Secretary approval lists show only requests on work items the secretary created.
- Done or cancelled work items hold no subscribers.
- Your work shows a created-work-items summary for levels above staff.

## Requirements added in 2.15.0

| Requirement                     | Acceptance                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Export work item lists to Excel | Same filters and order as the list; never a row the list hides; guests refused; over 10,000 rows refused |
| Assistant manager position      | Assignable in God Mode, survives placement saves, outranks supervisors, below managers                   |
| Authors manage announcements    | Edit and delete from the Announcements page while the author may still post; nobody else                 |
| Announcement email              | Markdown rendered; button opens the Announcements page; preview sample in God Mode                       |
| Markdown in chat                | Rendered in every conversation; mentions and links keep working; typed text keeps its meaning            |
| File cards                      | Icon, name, size, preview, download; only this app's files are previewed or kept                         |
| Usable mentions                 | Cards and chips work inside the work item panel; description mentions notify                             |

## Requirements added in 2.15.1

| Requirement                          | Acceptance                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Descriptions, comments, history      | Description column plus Comments and Activity sheets, one row per entry, only for exported work items |
| Export never shows more than the app | Entries from departments the user is not in are left out; unseen work items are never named           |

## Requirements added in 2.15.2

| Requirement                 | Acceptance                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| Easy-to-remember passwords  | Any 8 or more characters are accepted on sign-up, set, change and reset; no character mix needed |
| Strictness stays adjustable | God Mode can require Strong or Very strong; nothing below 8 characters is ever accepted          |

## Requirements added in 2.17.0

| Requirement               | Acceptance                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Space sign-in for apps    | An internal app signs a person in through `/auth/oidc` (code flow with PKCE) and receives their claims |
| Member by default         | Every active Space account gets `role: member` unless an override or the app default says otherwise    |
| Roles managed in God Mode | God Mode > Apps sets admin, member or no access per person and the default per app, all audited        |
| Revocation                | No access or a deactivated account: no new tokens, and live tokens are deleted at once                 |
| Who did what              | Tokens carry `sub`, `name`, `email`, `preferred_username` for each app's history log                   |

## Requirements added in 2.16.0

| Requirement                 | Acceptance                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Display names with spaces   | "Budi Santoso" saves; leading, trailing and repeated spaces are trimmed and collapsed on save                  |
| One way to attach           | Comments, create work item, Attachments, wiki, chat and announcements each have a paperclip, drop and paste    |
| Wide types everywhere       | Comment and description uploads take the same list as chat, wiki and pages; avatar, cover and logo stay images |
| Several attachments at once | The Attachments section uploads each picked, dropped or pasted file on its own                                 |

## Requirements added in 2.15.3

| Requirement             | Acceptance                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| Inbox cleanup runs      | The worker registers the task; once a day, older notifications are archived or deleted as set   |
| No silent dead schedule | The test suite fails when any scheduled task is not registered in a freshly started interpreter |

## Architecture

- `apps/web` React Router app, `apps/admin` God Mode, `apps/live` collaborative
  editing, `apps/api` Django API with Celery workers.
- PostgreSQL, Redis, RabbitMQ, MinIO, Caddy. Docker Compose.
- Work rules live in `plane/utils/aturan`. Positions and placement live in
  `plane/db/models/hierarki.py` and `plane/db/penempatan.py`.

## Implementation notes for 2.18.0

- Generation runs in Celery (`plane/bgtasks/laporan_progres_task.py`). The row
  is a state machine (queued, processing, completed, failed), and every write
  checks `percobaan`, so a stale or doubled run never overwrites a newer one.
  A run stuck for 15 minutes can be started again.
- Claude config and client live in one place, `plane/utils/claude.py`.
  Structured output with a JSON schema; server-side refusal fallback on models
  that accept it.
- `plane/utils/laporan_progres_susun.py` is pure: it merges Claude's grouping
  with the source items and guarantees each item lands in exactly one row.
  The xlsx writer is `plane/utils/laporan_progres_xlsx.py`.
- AI work item creation (`POST .../projects/<id>/ai-work-items/`) only proposes.
  `plane/utils/ai_work_items.py` is pure: it builds the prompt from the project's
  real options (states, labels, modules, assignable members from
  `bisa-ditugaskan`, visible parent candidates) and drops any id, date or HTML
  the model invents. Nothing is written by that endpoint; the web saves each
  reviewed row through the normal project store or the draft store, so approval,
  ownership and hierarchy rules still apply. Rate limit 10 per minute per user.
  Cycles were removed (KEP-53), so no cycle field.
- Selection: assigned to the person, not draft, not cancelled or triage, and
  completed, commented on, changed by them, or created in the range (office
  days). Filtered by what the author may see, as on the KPI page.

## Implementation notes for 2.17.0

- `peran_efektif` in `plane/authentication/oidc/akses.py` is the only place
  that decides app access. Authorize, code exchange, refresh and `/userinfo`
  all call it.
- `AplikasiInternal` holds an app's default role; `AksesAplikasi` rows are
  per-person overrides. No row means the default, so new accounts need no rows.
- The sign-in return trip stores the authorize request in the cache behind a
  one-time `/auth/oidc/lanjut/<token>/` link, because the web `next_path`
  rejects long or encoded redirect URIs.
- App integration guide: `paradise/SSO.md`.

## Implementation notes for 2.16.0

- Picker, drop and paste go through `useFileIntake` and `AttachButton` in
  `apps/web/core/lib/file-intake/`. Paste reads files with `berkasDariTempel`,
  which keeps Excel and Word cell copies as text.
- Editors take picked files through `editorRef.insertFiles`, which runs the same
  routing as paste and drop: images inline, other files to the host's
  `attachFiles` (work item attachments) or a file block.
- The editor's `ACCEPTED_ATTACHMENT_MIME_TYPES` is built from
  `EXTENSION_MIME_TYPES` in `@plane/constants`. Add a type there, and on the
  server in `plane/utils/tipe_unggahan.py`.
- `allowed_mime_types` in `plane/app/views/asset/v2.py` gives the full list to
  page, comment, description, chat and wiki entities.

## Implementation notes for 2.15.3

- Task modules under `plane/bgtasks` are not discovered automatically. A new
  scheduled task goes into `CELERY_IMPORTS` in `plane/settings/common.py`.
- Archiving sets `archived_at` to one timestamp per run, so a run can be undone
  by clearing the rows that carry it.

## Implementation notes for 2.15.2

- The server check is `sandi_cukup_kuat` in
  `plane/authentication/utils/kata_sandi.py`. Screens check only the length
  (`getPasswordStrength` in `packages/utils`), so a password refused by a
  stricter God Mode setting is reported after submit.
- Login rate limits are unchanged.

## Implementation notes for 2.15.1

- Comments and history are loaded with a fixed number of queries. Mentions are
  resolved in one pass (`sebutan_massal` in `plane/utils/teks_html.py`).
- The history leaves out comment, reaction, vote and draft rows, as the app does.
- Excel cuts a cell at 32,767 characters. There is no separate limit on the
  number of comment or activity rows.

## Implementation notes for 2.15.0

- Export is synchronous. `plane/utils/daftar_tugas.py` holds the scoping shared
  by lists and export, `plane/utils/ekspor_tugas.py` the column registry.
- Markdown has two renderers (TypeScript and Python) checked against one
  fixture, `plane/tests/data/markdown_polos.json`.
- File cards use the existing `fileComponent` editor node. The server sanitizer
  is the boundary for its `src`.

## Known gaps

- Opening a work item panel can reload it on a background refresh and drop an
  unsent comment.
- Mentions typed on the Announcements page do not notify anyone.
- Announcement edits change text only, not attachments, and send no new email.
- The author of an announcement receives no email copy.
