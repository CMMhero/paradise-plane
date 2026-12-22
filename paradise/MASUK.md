# Sign in without a password

Space accepts three sign-in methods besides a password and an email code:
passkeys, authenticator app codes, and a QR code approved from a phone. Each
one ends in the same Space session as the password form, so every app that
signs in through Space (`paradise/SSO.md`) works with them unchanged.

This page is for staff who want to use them, for the admin who manages them in
God Mode, and for the developer who maintains the code
(`apps/api/plane/authentication/masuk/`).

## What each method needs

| Method             | What you need                                                                             | Set up in                                      |
| ------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Passkey            | Windows Hello, Touch ID, Face ID, a phone's fingerprint or screen lock, or a security key | Settings > Security > Passkeys                 |
| Authenticator app  | Google Authenticator, Microsoft Authenticator, 1Password, or any TOTP app                 | Settings > Security > Authenticator app        |
| QR from your phone | A phone where you are already signed in to Space                                          | Nothing to set up                              |
| Recovery codes     | Ten one-time codes you saved                                                              | Given with your first passkey or authenticator |

Password and email code sign-in stay as they are. Nobody has to switch.

## Passkeys (fingerprint, face, PIN)

A passkey is a key pair kept by your device. Space stores only the public half
and a signature counter. Signing in asks the device to prove it is you with
your fingerprint, your face, or the device's own screen-lock PIN, then sign a
fresh challenge from Space. That PIN never leaves the device.

- To sign in, choose "Sign in with a passkey" on the sign-in screen, or tap
  the email field and pick the passkey the browser suggests there.
- To use your phone's passkey on a computer, pick "use a phone or tablet" in
  the browser's own passkey dialog and scan the QR it shows with that phone.
  This is a browser feature and needs Bluetooth on both devices.
- To add one, go to Settings > Security > Add a passkey. Space asks you to
  confirm it's you first if you signed in more than 10 minutes ago.

Passkeys must be discoverable and must verify the user (`residentKey` and
`userVerification` are `required`), so a passkey always means "this device
and this person".

### Why there is no separate PIN

People asked for "PIN" sign-in. A short number typed into a web page can be
guessed and can be phished by a fake sign-in page, so Space does not offer
one. The PIN people know from Windows Hello or a phone's lock screen already
works through passkeys, and it never reaches Space or a fake page. The settings
page says this where people look for a PIN.

## Authenticator app

The app shows a new 6-digit code every 30 seconds (TOTP, RFC 6238, SHA1 so
every app reads the QR).

- To set it up, go to Settings > Security > Authenticator app > Set up, scan
  the QR (issuer "Paradise Space") or type the key, then enter one code to turn
  it on.
- To sign in, choose "Other ways: Authenticator app" on the sign-in screen and
  type your email and the current code.
- A code from the current or the previous 30-second step is accepted, once.
  The same code never works twice.
- Wrong codes are counted per email and network address: five in 15 minutes,
  or twenty in a day, lock code sign-in for that email from that address only.
  An IPv4 address counts on its own. An IPv6 address counts by its /64, because
  one home or phone connection usually gets a whole /64 and could otherwise
  rotate through it.
  Across all addresses an email gets fifty tries a day, so someone guessing from
  many addresses runs out, while one address that keeps failing never locks the
  owner out elsewhere. Other sign-in methods keep working. God Mode can clear
  every count for that member without touching anything else ("Unlock codes",
  see God Mode below), and a reset clears them too. The count follows the email typed,
  whether or not the account exists, so the answer never tells anyone which
  emails have accounts.
- Each try reserves its place in the count before the code is checked (an
  atomic Redis `INCR`, then a compare). Requests sent at the same moment can't
  slip past the limit, and a locked address doesn't eat into the email's daily
  fifty.
- The secret is encrypted with the server's `SECRET_KEY`, like the other
  stored secrets. Changing `SECRET_KEY` turns every authenticator off; people
  set theirs up again.

## Recovery codes

Adding your first passkey or authenticator app shows ten codes like
`k7m2p-xq9ra`. Each works once, in place of an authenticator code ("Other
ways: Recovery code"). Space stores only a hash. Using one emails you with the
number of codes left. "Create new codes" replaces all ten. Removing your last
passkey and authenticator removes the codes too.

The rule: recovery codes stand in for your own passkeys and authenticator, so
they work only while you have at least one of those that God Mode still has
switched on. If you only have passkeys and God Mode turns passkeys off, your
codes stop working until passkeys come back on. Checking a code always costs
the same ten hash checks, whether the email exists, how many codes are left, and
which one matches, so the response time gives nothing away.

## QR sign-in (phone approves the computer)

1. On the computer, choose "Scan a QR code with your phone". Space shows a QR
   and a two-digit number. The QR lasts 2 minutes and renews itself up to three
   times.
2. Scan it with the phone's camera. The phone opens
   `https://space.paradiseperkasa.com/qr/<code>`. If the phone isn't signed in
   yet, it signs in first (a passkey works) and comes back.
3. The phone shows the computer's browser, system, IP address and time, and
   three numbers. The IP is the one Space's proxy saw, not one the computer
   claimed (see "Client address" below). Pick the number on the computer's
   screen. A wrong pick blocks the request for good, so guessing doesn't work.
   That is all: a phone that is already signed in approves with the number
   alone, with no password, authenticator code or email code, however long ago
   it signed in. Only a phone whose own session came from a QR approval has to
   confirm it's you first, so approvals can't be chained from one computer to
   the next.
4. The computer signs in within two seconds and continues where it was going,
   for example back to the app that sent you.

The QR address alone is useless to anyone who photographs it. Only the browser
that showed the QR holds the second secret (an `HttpOnly`, `SameSite=Strict`
cookie scoped to that one request), and only it can turn the approval into a
session, once, within 60 seconds of approval. Every approval and denial goes to
God Mode > Logs > Audit log as "QR sign-in".

The cookie is always `Secure`, except when the server runs with `DEBUG=1` for
local development. A computer on plain `http://128.159.110.5` therefore can't
finish a QR sign-in; it needs the https address, like passkeys. The sign-in
screen doesn't offer QR there (`window.isSecureContext` is false), and if a
status check is still refused, the computer shows the error instead of waiting
silently. Passwords and email codes don't depend on that cookie and keep working
over the IP address.

A computer signed in by QR has not proved anything itself. Its session is not
"freshly verified", so it must confirm it's you before adding a passkey or an
authenticator, before approving another computer's QR, and before setting a
first password (one it would otherwise set without knowing an old one). A
password set that way could sign in elsewhere as fresh proof, so it counts as a
new sign-in method. Changing the account email, creating an API token and
deactivating the account need the same confirmation (see "Confirm it's you"
below). One approval can't be chained into more.

An approval dies if, before the computer redeems it, God Mode resets that
member's sign-in methods, deactivates or deletes the account, or switches QR
sign-in off.

The number match stops accidental and blind approvals. It does not stop
someone who tricks you into scanning their screen and reads the number to you,
so the phone also shows where the request comes from and tells people never to
approve a code someone sent them.

## Apps that sign in with Space

An app sends people who aren't signed in to
`/?next_path=/auth/oidc/lanjut/<token>/`. All three new methods take that
`next_path`, check it with the same `get_safe_redirect_url` as the password
form, and answer with the URL to load next. The web app loads it, Space finishes
the authorize request, and the app gets its code. The contract tests run this
whole trip for a passkey, an authenticator code and a QR approval
(`TestOidc` in `apps/api/plane/tests/contract/app/test_masuk_tanpa_sandi.py`).

## The IP and plain http trap

Passkeys belong to one domain. The browser refuses them on an IP address or a
plain `http` page, with an error nobody understands. Some staff open Space as
`http://128.159.110.5` inside the office, and some base URLs in the production
`.env` still use that address.

What happens now:

- The passkey address comes from God Mode (Access methods > Passkey address),
  or, when that is empty, from `WEB_URL`, then `APP_BASE_URL`. An IP, plain
  http (except `localhost`), or an origin outside the RP ID is refused, both
  when saving in God Mode and when reading.
- When the sign-in page or Settings is open on any other address, the passkey
  button is replaced by a note: "Passkeys only work at
  https://space.paradiseperkasa.com", with a link that keeps `next_path`.
- The QR on a computer always points at the https address, so a phone outside
  the office network can open it even when the computer used the IP.
- If no valid https address is known, passkeys stay off and God Mode shows why
  under Access methods.

The fix for staff is to bookmark `https://space.paradiseperkasa.com`.

## Changing sign-in methods: "Confirm it's you"

Adding, renaming and removing passkeys, setting up or removing the
authenticator, and creating new recovery codes need
proof in the last 10 minutes. Otherwise Space asks to confirm with a passkey, an
authenticator code, the password, or an email code, whichever the person has
and God Mode has switched on. Every sign-in counts as fresh proof except a QR
sign-in. The owner gets an email whenever a method is added or removed.

The same 10-minute proof guards the other things that decide who can get into
the account, for every session, not only QR ones:

| Action                                                                       | Why it's gated                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Change email (`POST users/me/email/generate-code/`, `PATCH users/me/email/`) | The email receives sign-in codes and password resets. Moving it is a takeover. |
| Create an API token (`POST users/api-tokens/`)                               | A token works without any session and outlives a God Mode reset.               |
| Deactivate your own account (`DELETE users/me/`)                             | Irreversible for the member, and it removes their sign-in methods.             |

Checked and left open: renaming or deleting an API token (label only;
`is_service` is now read-only so a token can't be hidden from the list),
unlinking an OAuth account (`DELETE users/me/accounts/<id>/` only removes
access), profile and user `PATCH` (email, password and `is_active` are
read-only there), and accepting workspace invitations (membership, not sign-in).
Space has no per-user sessions list. The web app opens "Confirm it's you" when
any of these answers `VERIFICATION_REQUIRED`, then retries
(`components/account/masuk/konfirmasi-ulang.tsx`).

Setting a password follows the same rule from the other side. Changing it with
the old password counts as fresh proof. Setting the first one (email-code and
OAuth accounts have none) proves nothing, so the session keeps whatever
freshness it had and the 10 minutes don't restart. Someone who signed in with
an email code or OAuth can set a first password at any time. A session signed
in by QR must confirm first; Settings > Security opens "Confirm it's you" and
then saves the password.

## God Mode

- Access methods has one switch each for Passkeys, Authenticator app and QR
  sign-in (on by default). Turning one off hides it on the sign-in screen and
  the server refuses it. They never count as "the last method left", because
  people set them up after signing in another way. Recovery codes follow the
  passkey and authenticator switches.
- Passkey address holds the RP ID and origin, empty by default. See the trap
  above.
- Members > edit a member > Sign-in methods lists passkeys (name, added, last
  used), the authenticator app and recovery codes left, with no secrets.
  "Reset" removes one kind or all of them, ends every session of that person
  (a lost phone stays signed in otherwise), cancels QR approvals not yet
  redeemed, clears their wrong-code counts, writes the audit log, and emails the
  member. They then sign in with a password or email code and add new ones.
- "Unlock codes" on the same panel only clears the member's wrong-code counts
  (for example after someone guessed from many addresses and locked the
  authenticator for the day). Methods and sessions stay, and the audit log
  records it.
- Deactivating or deleting a member (Members, or ending sessions with
  "deactivate") also removes their passkeys, authenticator and recovery codes.
  So does a member deactivating their own account in Settings, which runs in
  one transaction.
  Restoring the account later doesn't bring them back; the member sets them up
  again.

## God Mode sign-in

God Mode (`/god-mode/`) offers the same methods as Space, in this order:

1. **Continue as \<name\>**, when this browser already has a Space session for a
   Super Admin. One click, no second sign-in.
2. **Sign in with a passkey**, the same passkeys people add in Space.
3. **Email**, then the password. The form opens on the password; the email
   code, authenticator app and recovery code sit under "Other ways".

QR sign-in is not offered. A QR session proves nothing about the computer
itself, and Space already makes such sessions confirm before sensitive changes;
God Mode is more sensitive than any of them.

Every method checks the person the same way Space does (same passkey check,
same wrong-code limits, same emailed code), then requires an `InstanceAdmin`
row with role 15 or more, the same rule every God Mode page uses. Someone who
signs in fine but isn't a Super Admin sees "this account is not a Super Admin"
and gets no admin session. A wrong code or unknown passkey gets the same answer
as on the Space sign-in screen, so the screen never tells a stranger which
emails belong to admins. An email code for an email with no account never
creates one.

**Sessions.** God Mode keeps its own cookie (`admin-session-id`, length from
God Mode > Rules "God Mode session minutes"). None of the new methods creates a
Space session, and "Continue as" leaves the Space session as it was. "Continue
as" is refused for a "view as member" session and for a session that came from
a QR approval and hasn't confirmed since (`VERIFICATION_REQUIRED`); confirming
in Space Settings > Security makes it work for the next 10 minutes. Signing out
of God Mode doesn't sign you out of Space.

**Password.** Space still accepts passwords, so God Mode does too, listed last
with a note to prefer a passkey or a code. It is also the way back in when
email, passkeys and the authenticator are all unavailable. First-time setup
(`admin/sign-up`) still creates the first Super Admin with a password.

**Passkey address.** God Mode runs on the Space origin in production
(`https://space.paradiseperkasa.com/god-mode/`), so the passkey address in
Access methods covers it with no extra setting. If God Mode ever runs on its
own origin, set `ADMIN_BASE_URL` to it: the server accepts that origin for God
Mode passkeys only when it is https (or localhost) and its host is the RP ID or
a subdomain of it, e.g. `https://admin.space.paradiseperkasa.com`. Anything
else is ignored, and the screen shows a link to God Mode at the address where
passkeys work. In development (`localhost:3001` beside `localhost:3000`) this
works with RP ID `localhost`.

**Theme.** God Mode reads and saves the same `Profile.theme` as Space
(light, dark, the contrast themes, a custom palette, and the display
preferences: scheme, hue, font, density, motion) through
`/api/instances/admins/me/preferences/`. Picking a theme in the God Mode user
menu changes it in Space too. Before sign-in, the screen uses the theme Space
last set in this browser. God Mode stays in English (decision of 30 Oct 2026);
the Space language setting doesn't change it.

Endpoints, all under `/api/instances/admins/` so they use the admin cookie,
CSRF checked, JSON, `{ "redirect": url }` on success:

| Method and path                  | Purpose                                                               |
| -------------------------------- | --------------------------------------------------------------------- |
| `GET sign-in/options/`           | Methods switched on, passkey origins, and the "Continue as" candidate |
| `POST sign-in/space-session/`    | Continue with the Space session in this browser (20 per minute)       |
| `POST sign-in/passkey/begin/`    | Passkey challenge, its own purpose (`masuk_admin`)                    |
| `POST sign-in/passkey/finish/`   | `{credential}`                                                        |
| `POST sign-in/code/`             | `{method: "email", "totp" or "recovery", email, code}`                |
| `GET`/`PATCH me/preferences/`    | `Profile.theme`, merged on save                                       |

The email code itself is sent by the Space endpoint `POST /auth/magic-generate/`.
New error: `ADMIN_NOT_INSTANCE_ADMIN` (5195). Code:
`apps/api/plane/license/api/views/masuk_admin.py`, tests in
`apps/api/plane/tests/contract/app/test_masuk_god_mode.py`.

## Deactivated and deleted accounts

No sign-in method lets an inactive or deleted account in, and signing in never
turns an account back on. Only God Mode does that. The check sits in two
places that every method passes through: the shared adapter
(`complete_login_or_signup`, used by password, email code and OAuth) and
`selesaikan_masuk` (passkey, authenticator, recovery code, QR). The second one
matters because a passkey finds its owner by credential, not by email, so the
scrubbed email of a deleted account never stops it.

Upstream Plane let an inactive account through when `last_logout_time` was
empty and then switched it back on. God Mode deactivation and deletion never
set that field, so a deactivated member could simply sign in again. Paradise
doesn't create inactive accounts anywhere, so `is_active` alone now decides.

## Client address

Space shows and limits by the client's IP address: QR approval shows it,
sign-in limits count by it, and the audit log records it. All of them read one
value.

- Caddy is the first thing a request reaches. The office router forwards ports
  80 and 443 to it unchanged, and nothing (no CDN, no other proxy) sits in
  front. So the address Caddy sees is the client.
- `trusted_proxies` in `apps/proxy/Caddyfile.ce` is now empty by default. It
  used to be `0.0.0.0/0`, which trusted every client, so anyone could send
  `X-Forwarded-For: 1.2.3.4` and Django took it as their address (it read the
  leftmost entry). Now Caddy throws away client-sent `X-Forwarded-For` and
  overwrites `X-Real-IP` with `{client_ip}` on every request.
- Django (`plane/utils/ip_address.py`) reads `X-Real-IP`, then the rightmost
  `X-Forwarded-For` hop, and only when the request comes from an internal
  address (Caddy on the Docker network, or localhost in development). A request
  from a public address uses that address. `AlamatKlienMiddleware` runs first
  and writes the result into `REMOTE_ADDR`, so DRF throttles, the audit log and
  login history all key on it, not on a header the client chose.
- If a CDN or another proxy is ever put in front of Caddy, set
  `TRUSTED_PROXIES` to its address ranges and pass that variable to the `proxy`
  service in `docker-compose.yml`. Never `0.0.0.0/0`.

## Endpoints

Sign-in screen (CSRF checked, JSON, `{ "redirect": url }` on success):

| Method and path                  | Purpose                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| `POST /auth/passkey/begin/`      | Challenge for any passkey (300 per minute per address)               |
| `POST /auth/passkey/finish/`     | `{credential, next_path}`                                            |
| `POST /auth/code-sign-in/`       | `{method: "totp" or "recovery", email, code, next_path}`             |
| `POST /auth/qr/`                 | New QR request, sets the request's cookie                            |
| `GET /auth/qr/<token>/status/`   | `pending`, `approved`, `denied`, `used`, `expired` (cookie required) |
| `POST /auth/qr/<token>/redeem/`  | `{next_path}`, once, cookie required                                 |
| `GET /auth/qr/<token>/`          | What the phone shows (signed in)                                     |
| `POST /auth/qr/<token>/passkey/` | Passkey challenge for approving (signed in)                          |
| `POST /auth/qr/<token>/approve/` | `{number, credential?}` (signed in)                                  |
| `POST /auth/qr/<token>/deny/`    | (signed in)                                                          |

Settings (`/api/users/me/sign-in-methods/`, CSRF checked unlike the rest of
`/api/`): `GET` the list, `verify/`, `verify/email-code/`,
`verify/passkey-options/`, `passkeys/options/`, `passkeys/`,
`passkeys/<id>/` (`PATCH` name, `DELETE`), `authenticator/setup/`,
`authenticator/` (`POST` code, `DELETE`), `recovery-codes/`.

God Mode: `GET` and `POST /api/instances/members/<id>/sign-in-methods/` with
`{"methods": ["passkey", "totp", "recovery"] or ["all"]}`, and
`POST /api/instances/members/<id>/sign-in-methods/unlock/` to clear the
wrong-code counts only.

Errors are `{error_code, error_message}`, codes 5200 to 5222 in
`apps/api/plane/authentication/adapter/error.py`. A wrong code and an unknown
email give the same answer.

## Data

| Table                 | Holds                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `kunci_sandi`         | One passkey: credential id, COSE public key, sign count, transports, name, last used                                                            |
| `autentikator`        | One per person: encrypted secret, active since, last accepted time step                                                                         |
| `kode_pemulihan`      | Ten rows per person: PBKDF2 hash, used at                                                                                                       |
| `permintaan_masuk_qr` | QR requests: token, cookie secret hash, number, status, who approved from where. Undecided ones are removed after a day, the rest after 90 days |

All four are hard-deleted, never soft-deleted. Migration `0201_masuk_tanpa_sandi`
only creates tables. It is numbered after 0198 to 0200 from the other 2.25 branches,
and its dependency must point at `0200_issue_completed_by` once those are merged.

The code keeps one registry of methods (`masuk/metode.py`: key, God Mode switch,
strength, reset and code check). Every method ends in `masuk/sesi.py`
`selesaikan_masuk`, which goes through the same adapter as the other sign-ins
(deactivated accounts and bots refused, last sign-in recorded, invitations
processed), then `user_login`.

## Operator notes

- This release changes `apps/proxy/Caddyfile.ce`. `deploy.sh` sees a different
  Caddyfile and recreates every service once, so deploy in a quiet period. The
  proxy, api and web must go out together: Django now trusts `X-Real-IP` from
  Caddy, and only the new Caddyfile overwrites it.
- Nothing to change in the production `.env`. The `proxy` service never
  received `TRUSTED_PROXIES`, so production ran on the old `0.0.0.0/0` default
  until now. After deploy, check from outside the office that a sign-in shows
  your real address on a QR approval screen and in God Mode > Logs, and that
  sending `X-Forwarded-For: 1.2.3.4` doesn't change it.
- `Caddyfile.saas` (mounted by `docker-compose-shared.yml`, never run yet) now
  follows the same rule as `Caddyfile.ce`: empty `trusted_proxies`, strict, and
  `X-Real-IP` set from `{client_ip}`. `Caddyfile.aio.ce` belongs to the
  upstream AIO image we don't build; it still trusts `0.0.0.0/0` and carries a
  comment saying what to change before using it.
- `docker-compose-local.yml` publishes `api:8000` on `127.0.0.1` only. Django
  trusts `X-Real-IP` from internal addresses, so the dev api must not be
  reachable from the network.

- New Python packages: `webauthn==2.8.0` (3.x needs `cryptography>=49`, and the
  repo pins 48.0.1), `pyOpenSSL==26.2.0`, `pyotp==2.9.0`. No new system packages.
  New web packages: `@simplewebauthn/browser` 14.0.0 and `uqr` 0.1.3.
- No new environment variables. The God Mode keys `ENABLE_PASSKEY_LOGIN`,
  `ENABLE_TOTP_LOGIN`, `ENABLE_QR_LOGIN`, `PASSKEY_RP_ID` and `PASSKEY_ORIGIN`
  are created by `configure_instance` on start.
- After deploy, open God Mode > Access methods and check that the passkey
  address reads `https://space.paradiseperkasa.com`.
