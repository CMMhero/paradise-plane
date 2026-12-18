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
- Five wrong codes in 15 minutes, or twenty in a day, lock code sign-in for
  that email. Other sign-in methods keep working. The count follows the email
  typed, whether or not the account exists, so the answer never tells anyone
  which emails have accounts.
- The secret is encrypted with the server's `SECRET_KEY`, like the other
  stored secrets. Changing `SECRET_KEY` turns every authenticator off; people
  set theirs up again.

## Recovery codes

Adding your first passkey or authenticator app shows ten codes like
`k7m2p-xq9ra`. Each works once, in place of an authenticator code ("Other
ways: Recovery code"). Space stores only a hash. Using one emails you with the
number of codes left. "Create new codes" replaces all ten. Removing your last
passkey and authenticator removes the codes too.

## QR sign-in (phone approves the computer)

1. On the computer, choose "Scan a QR code with your phone". Space shows a QR
   and a two-digit number. The QR lasts 2 minutes and renews itself up to three
   times.
2. Scan it with the phone's camera. The phone opens
   `https://space.paradiseperkasa.com/qr/<code>`. If the phone isn't signed in
   yet, it signs in first (a passkey works) and comes back.
3. The phone shows the computer's browser, system, IP address and time, and
   three numbers. Pick the one on the computer's screen. A wrong pick blocks the
   request for good, so guessing doesn't work. If you have a passkey, the phone
   also asks for it. If the passkey isn't on that phone, confirm with a password
   or email code instead.
4. The computer signs in within two seconds and continues where it was going,
   for example back to the app that sent you.

The QR address alone is useless to anyone who photographs it. Only the browser
that showed the QR holds the second secret (an `HttpOnly`, `SameSite=Strict`
cookie scoped to that one request), and only it can turn the approval into a
session, once, within 60 seconds of approval. Every approval and denial goes to
God Mode > Logs > Audit log as "QR sign-in".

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
authenticator, and creating new recovery codes need a sign-in in the last 10
minutes. Otherwise Space asks to confirm with a passkey, an authenticator code,
the password, or an email code, whichever the person has. Every sign-in method
counts as a fresh sign-in. The owner gets an email whenever a method is added
or removed.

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
  (a lost phone stays signed in otherwise), writes the audit log, and emails the
  member. They then sign in with a password or email code and add new ones.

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
`{"methods": ["passkey", "totp", "recovery"] or ["all"]}`.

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

- New Python packages: `webauthn==2.8.0` (3.x needs `cryptography>=49`, and the
  repo pins 48.0.1), `pyOpenSSL==26.2.0`, `pyotp==2.9.0`. No new system packages.
  New web packages: `@simplewebauthn/browser` 14.0.0 and `uqr` 0.1.3.
- No new environment variables. The God Mode keys `ENABLE_PASSKEY_LOGIN`,
  `ENABLE_TOTP_LOGIN`, `ENABLE_QR_LOGIN`, `PASSKEY_RP_ID` and `PASSKEY_ORIGIN`
  are created by `configure_instance` on start.
- After deploy, open God Mode > Access methods and check that the passkey
  address reads `https://space.paradiseperkasa.com`.
