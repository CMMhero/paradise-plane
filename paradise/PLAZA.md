# Connecting Paradise Plaza

Paradise Plaza is the productivity and gamification service (focus timer,
streaks, XP, badges, daily games). It runs on its own at
`https://plaza.paradiseperkasa.com` with its own database. Space and Plaza
talk in three ways, and this page covers the Space side of each:

1. Plaza signs people in with Space (OIDC, like every other internal app).
2. Space sends issue and comment events to Plaza through a workspace webhook.
3. Plaza calls a small signed API on Space, `/api/internal/plaza/`, to read
   people and work items and to log focus time.

The design and the Plaza side live in the Plaza repo, `docs/ARCHITECTURE.md`.

## Operator setup, once

Do these in order. Each step works without the next one.

### 1. Register Plaza for Sign in with Space

Plaza is in the list of `python manage.py daftarkan_aplikasi_internal`. Run it
in the api container after the deploy that ships 2.25.0:

```sh
docker exec api python manage.py daftarkan_aplikasi_internal
```

It registers Plaza (slug `plaza`) inactive, with the roles `admin` and
`member`, default role `member`, redirect URI
`https://plaza.paradiseperkasa.com/api/auth/callback` and post-logout URI
`https://plaza.paradiseperkasa.com/`. Apps already registered are left alone,
so rerunning it is safe.

Then, in God Mode > Sign-in & access > Apps > Paradise Plaza:

1. Check the redirect URI matches the callback Plaza really uses, and fix it in
   **Edit** if not.
2. Set **admin** as an override for the people who run events, holidays and
   radio moderation. Everyone else gets `member` from the default.
3. Click **Regenerate secret** and put the client id and secret in Plaza's env.
4. Turn the app on in **Edit**.

Plaza keys its users on the `sub` claim. It is the Space user id
(`str(User.id)`, a UUID), the same value the internal API returns as `sub`.
Everything else about the flow is in `paradise/SSO.md`.

### 2. Turn on the internal API

God Mode > Integrations > Paradise Plaza.

1. **Key ID**: leave `plaza` unless you are rotating keys.
2. **Secret**: click **Generate secret**, then **Save**. The secret is stored
   encrypted and shown masked, like the Claude key. Copy it into Plaza's env
   together with the key ID.
3. **Plaza URL**: `https://plaza.paradiseperkasa.com`.
4. Turn on **Connected** and save.

While the switch is off, or the key ID or secret is empty, every
`/api/internal/plaza/` route answers 404. Changing the secret takes effect on
the next request, so update Plaza at the same time. Every save appears in
Logs > Audit log, with the secret hidden.

### 3. Register the webhook

In Space, open the company workspace, then Settings > Webhooks > Add webhook:

- URL: `https://plaza.paradiseperkasa.com/hooks/space`
- Events: pick **Select individual events** and tick **Work items** and
  **Work item comments** only. These are the `issue` and `issue_comment`
  events.
- Save. Space shows the secret key (`plane_wh_...`) once. Put it in Plaza's env
  as its webhook secret.

Every delivery carries `X-Plane-Event`, `X-Plane-Delivery` (a UUID per
delivery) and `X-Plane-Signature`, the hex HMAC-SHA256 of the raw body with
that secret. Space signs `json.dumps(payload)` and sends the same bytes, so
Plaza must check the signature against the raw body before parsing it.

Space refuses to deliver to private addresses. If
`plaza.paradiseperkasa.com` ever resolves to a private IP from the api
container, add it to `WEBHOOK_ALLOWED_HOSTS` in the api env. After five failed
retries Space turns the webhook off and emails whoever created it; turn it back
on from the same screen.

## The internal API (Contract 2)

Base path `/api/internal/plaza/`. JSON in and out. Times are ISO 8601 in UTC
(`2026-12-18T02:00:00+00:00`), dates are `YYYY-MM-DD`. No session, no CSRF,
no per-person access rules: Plaza is trusted as a service, so keep the secret
server-side.

### Signing a request

Every request carries two headers:

```
Authorization: Plaza <key-id>:<signature>
X-Plaza-Timestamp: <unix seconds>
```

The timestamp is ASCII digits only, at most 12 characters. Anything else is a
401, like every other auth failure.

The signature is the lowercase hex HMAC-SHA256, keyed with the secret, of four
lines joined by `\n`:

```
<METHOD, upper case>
<path with query string, exactly as sent>
<the timestamp, exactly as in the header>
<sha256 hex of the raw body; the hash of "" for GET>
```

The path includes the query string as it goes over the wire, percent-encoding
and all, for example `/api/internal/plaza/users/?updated_since=2026-12-18T00%3A00%3A00.000Z`.
Space signs what it receives (`request.get_full_path()`), so sign the URL you
actually send rather than rebuilding it.

Space rejects a request with 401 when the header is malformed, the key ID is
not the configured one, the timestamp is more than 300 seconds from Space's
clock, the signature does not match, or the same signature was already used.
The response body is always `{"detail": "Unauthorized"}`; the reason only goes
to the api log as `plaza auth rejected` with `reason`, `method` and `path`.

One consequence of the replay rule: two identical requests in the same second
carry the same signature, and the second one gets 401. Plaza should not send
the same GET twice at once, and on a 401 it can retry once with a fresh
timestamp.

### Test vector

Both sides test against these numbers. They were computed with Python's
`hmac` and with openssl, not with either implementation.

| Field     | Value                                            |
| --------- | ------------------------------------------------ |
| Key ID    | `plaza-test-key`                                 |
| Secret    | `plaza-contract2-test-secret-not-for-production` |
| Timestamp | `1797552000`                                     |

GET, empty body:

```
path      /api/internal/plaza/users/?updated_since=2026-12-18T00%3A00%3A00.000Z
signature b367cb966a894d602727ed879c7f63f0180e2fd7b56c1bc73092ec0dffac127a
```

POST, body exactly (no spaces):

```
path      /api/internal/plaza/issues/7b0c1f2e-4d5a-4c3b-9e8f-0a1b2c3d4e5f/worklogs/
body      {"user_sub":"2f6b8c1a-9d3e-4f5a-8b7c-6d5e4f3a2b1c","minutes":25,"started_at":"2026-12-18T02:00:00Z","note":"Focus block"}
signature 0e35bfa9dfdffdff9f71a7a59926ac88b83c6a6650489d06468d7c57d08292f4
```

The Space tests replay both requests end to end
(`apps/api/plane/tests/contract/app/test_plaza_internal_app.py`).

### Trying it by hand

```sh
KEY=plaza SECRET=<secret from God Mode> URL=https://space.paradiseperkasa.com
P='/api/internal/plaza/holidays/?year=2026'
TS=$(date +%s)
BODY_HASH=$(printf '' | sha256sum | cut -d' ' -f1)
SIG=$(printf 'GET\n%s\n%s\n%s' "$P" "$TS" "$BODY_HASH" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
curl -s "$URL$P" -H "Authorization: Plaza $KEY:$SIG" -H "X-Plaza-Timestamp: $TS"
# []
```

The same in Python:

```python
import hashlib, hmac, json, time, requests

BASE, KEY, SECRET = "https://space.paradiseperkasa.com", "plaza", "<secret>"

def call(method, path, body=None):
    raw = b"" if body is None else json.dumps(body, separators=(",", ":")).encode()
    ts = str(int(time.time()))
    canonical = f"{method}\n{path}\n{ts}\n{hashlib.sha256(raw).hexdigest()}".encode()
    sig = hmac.new(SECRET.encode(), canonical, hashlib.sha256).hexdigest()
    headers = {"Authorization": f"Plaza {KEY}:{sig}", "X-Plaza-Timestamp": ts, "Content-Type": "application/json"}
    return requests.request(method, BASE + path, data=raw, headers=headers, timeout=10)

print(call("GET", "/api/internal/plaza/users/").json()[:1])
```

### Endpoints

**`GET users/`** lists every Space account that belongs to a workspace, bots
excluded, oldest first. It is always the full list. There is no incremental
mode: deactivating an account in God Mode, deleting it, removing a member and
reactivating an invite all write `is_active` without touching `updated_at`, so
any "changed since" filter would miss exactly the changes Plaza cares about.
The office is small, so Plaza fetches the whole list on every sync. An
`updated_since` parameter from an older client is ignored.

```json
[
  {
    "sub": "2f6b8c1a-9d3e-4f5a-8b7c-6d5e4f3a2b1c",
    "email": "budi@paradiseperkasa.com",
    "display_name": "budi",
    "full_name": "Budi Santoso",
    "avatar_url": "https://space.paradiseperkasa.com/api/assets/v2/static/...",
    "is_active": true,
    "level": "supervisor",
    "division": { "id": "...", "kode": "IT", "nama": "Information Technology", "emoji": "💻" },
    "departments": [{ "id": "...", "project_id": "...", "nama": "IT SAP", "level": "supervisor", "is_lead": true }],
    "lead_of": ["<department id>"]
  }
]
```

`is_active` is the account flag and an active workspace membership. It is false
for an account deactivated in God Mode and for a member removed from the
workspace. Such accounts stay in the list so Plaza can hide their profile and stop granting XP.
A person Plaza knows who is missing from the list has no workspace membership
left at all; treat them as inactive too.
`division` comes from the person's God Mode placement with the highest
position (a manager's own division, otherwise the division of their
department), or null when they have no placement. `departments` lists every
department they are placed in; `project_id` is the department's project, or
null for a department that has none yet. `emoji` can be an empty string.
`avatar_url` is null when there is no photo.

`level` is the person's highest God Mode level, and each department entry
carries their level in that department. Levels, lowest first: `staff`,
`leader`, `supervisor`, `assistant_manager`, `manager`, `branch_manager`,
`secretary`, `director`. `level` is null when the person has no placement.
Managers are placed on a division, so they appear with that `division` and no
departments. Secretaries and directors cover the whole organisation and have
no division or department.

A lead is someone who can approve a staff member's work in that department.
Space answers this with the same functions its approval queue uses
(`calon_penyetuju` and `saring_penyetuju` in `plane/utils/hierarki.py`), so a
lead in Plaza is always an approver in Space. `is_lead` marks it on the
person's own department entries. `lead_of` lists every department they lead,
including departments they are not placed in. Edge cases, exactly as the code
behaves:

- **Leaders and staff** are never leads. Leaders direct staff but approve
  nothing. Approving also needs supervisor rank or higher, whatever the God Mode
  approver minimum level says.
- **Division managers** appear only in `lead_of`. They are placed on a division,
  so they have no department entry and no `is_lead`, yet they approve every
  department of their division.
- **Secretaries** cover the whole organisation, so they lead every department
  that has a project. The approval queue does the same: a secretary is a
  candidate approver on every project, so `lead_of` lists all of them.
- **Directors** are listed only when the God Mode rule `DIRECTOR_APPROVES` is
  `all`. Under the default they decide only items created by managers and
  above, and `lead_of` is computed for a staff member's submission, so they are
  left out. With the rule set to `never` they are never listed.
- **Super Admin** is never listed. Their approval is a fallback in the queue
  for a department with no approver at all, not a standing role.
- **A department with no project, or nobody who qualifies, has no leads.** No
  one's `lead_of` lists it.

`lead_of` can change without anyone's placement changing, because it follows the
God Mode approval rules. The cost of `GET users/` stays flat per person: Space
computes each person's supervised projects and each project's approvers once per
request.

**`GET issues/<id>/`** returns one work item, archived ones included. Plane
archives finished items automatically, and XP may re-read an item after that.
Deleted, draft and triage items answer 404.

```json
{
  "id": "...",
  "project_id": "...",
  "ref": "ITSAP-42",
  "name": "Fix the pump",
  "description_text": "Replace the seal",
  "priority": "high",
  "state_group": "completed",
  "estimate": { "value": "5", "kind": "points", "key": 2, "points": 5 },
  "start_date": "2026-12-01",
  "target_date": "2026-12-10",
  "completed_at": "2026-12-09T08:12:00+00:00",
  "completed_by": "<sub>",
  "created_at": "2026-12-01T01:00:00+00:00",
  "created_by": "<sub>",
  "assignee_ids": ["<sub>"],
  "sub_issue_count": 1,
  "logged_minutes": 45,
  "approval_status": "approved",
  "approved_at": "2026-12-11T03:00:00+00:00",
  "archived": false
}
```

- `estimate` is null without an estimate. `value` is the point's stored text
  (a number like `"5"` for points, a label like `"M"` for categories), and
  `kind` is the estimate system's type (`points`, `categories` or `time`).
  `key` is the point's position in its estimate system (an integer, ascending
  from smallest to largest), so custom category labels can be mapped by order.
  `points` is `value` as a number for `points` and `time` systems, and null for
  categories or a value that is not a number. Time estimates are an upstream
  enterprise feature that Space's UI does not offer.
- `completed_by` is the person who moved the item into the completed group.
  For an item that went through approval it is the staff member who submitted
  it, not the approver. It is null while the item is not completed, for items
  completed before Space 2.25 recorded it, and for changes made by background
  jobs.
- `description_text` is the description with the HTML stripped, `""` when
  empty.
- `created_by` can be null for items created by the system.
- `sub_issue_count` counts live sub-items (not archived, draft or triage).
  `logged_minutes` sums every time log on the item.
- `approval_status` is the latest approval request on the item: `none` (never
  asked), `pending`, `approved` or `rejected`. `approved_at` is when that
  request was approved, null otherwise.
- `archived` is true when the item or its project is archived.

**When an item counts as done for XP.** Grant when `state_group` is
`completed` and `approval_status` is not `pending`. Nothing else is needed,
because Space never lets an item that needs approval reach `completed` early:

1. When a staff member (anyone below the God Mode approval level, including
   people with no level) moves their own item to Done, Space drops the state
   change, writes a `pending` request and holds the item in In Progress.
2. A superior approves: the request becomes `approved` and Space moves the item
   to Done in the same transaction. `completed_at` is the submission time by
   default (God Mode "approval finish time"), `approved_at` the decision time.
3. A superior rejects: the request becomes `rejected` and the item goes back to
   In Progress.
4. A supervisor or manager who completes a staff member's item finishes it
   directly. No request is written, so `approval_status` stays `none` (or keeps
   an older `rejected`).

`pending` together with `completed` only exists on items submitted before the
hold was introduced (KEP-55); hold those until the status changes. Each state
change this flow makes sends an `issue` webhook with field `state_id` after the
transaction commits, so a re-read on that webhook sees the final state and
request. Approval in particular always produces one. A held item that was
already In Progress does not move, so submitting it sends no event.

**`GET users/<sub>/issues/?open=1`** lists open items (backlog, unstarted,
started) assigned to that person, for the focus timer picker. Closest due date
first, at most 200. 404 for an unknown `sub`.

```json
[
  {
    "id": "...",
    "project_id": "...",
    "project_name": "IT SAP",
    "ref": "ITSAP-42",
    "name": "Fix the pump",
    "priority": "high",
    "state_group": "started",
    "target_date": "2026-12-20"
  }
]
```

**`POST issues/<id>/worklogs/`** logs time on the item as that person:

```json
{ "user_sub": "<sub>", "minutes": 25, "started_at": "2026-12-18T02:00:00Z", "note": "Focus block" }
```

It goes through the same validation as Log time in Space, so `minutes` must
be between 1 and 1440. The person must be an active account and an active
member of the item's project with the Admin or Member role (guests get 403),
the same rule the Log time button follows. Archived, draft and triage items and
items in archived projects answer 404. A body that is not a JSON object answers 400. The log is stored
with `logged_at = started_at` and is created by that person, so it shows up as
theirs in Space.

The call is idempotent on (person, item, `started_at`), with `started_at` normalised to UTC first, so `09:00+07:00` and `02:00Z` are the same call. The first call answers
201, a repeat answers 200 with the log that already exists and changes nothing,
even if `minutes` differs. Concurrent repeats are serialized, so they never
create two rows.

```json
{
  "id": "...",
  "issue_id": "...",
  "user_sub": "<sub>",
  "minutes": 25,
  "started_at": "2026-12-18T02:00:00+00:00",
  "note": "Focus block"
}
```

Errors: 404 for an unknown item, 400 `unknown_user`, 400 `invalid_started_at`,
400 with field errors for bad `minutes`, 403 `user_inactive`, 403
`not_a_project_member`.

**`GET holidays/?year=`** always returns `[]`. Space has no store of office
holidays, so Plaza keeps its own list.

## Where the code is

- `apps/api/plane/plaza/autentikasi.py`: the God Mode settings, the signature
  and the DRF authentication class.
- `apps/api/plane/plaza/views.py` and `urls.py`: the endpoints.
- `apps/admin/app/(all)/(dashboard)/plaza/`: the God Mode card.
- Settings keys: `PLAZA_ENABLED`, `PLAZA_KEY_ID`, `PLAZA_SECRET` (encrypted),
  `PLAZA_BASE_URL`. The env variables of the same names only seed them the
  first time `configure_instance` runs.
