# Sign in with Space (SSO for internal apps)

Space is an OpenID Connect provider for our internal apps (yard-visualizer,
sap-material, tera, cipl-saipem, sap-export, inquiry, and pm-asset). People sign
in to an app with their Space account. Each app has its own list of roles,
defined in Space God Mode. Every active Space account gets the app's default
role; anyone who needs a different role, or should be kept out, gets a per-app
override. Each app stamps the Space user on its own history log.

This page is for the developer wiring an app to Space, and for the admin who
registers it.

## What the app gets

| Item      | Value                                                                          |
| --------- | ------------------------------------------------------------------------------ |
| Issuer    | `https://space.paradiseperkasa.com/auth/oidc`                                  |
| Discovery | `https://space.paradiseperkasa.com/auth/oidc/.well-known/openid-configuration` |
| Authorize | `https://space.paradiseperkasa.com/auth/oidc/authorize/`                       |
| Token     | `https://space.paradiseperkasa.com/auth/oidc/token/`                           |
| Userinfo  | `https://space.paradiseperkasa.com/auth/oidc/userinfo/`                        |
| JWKS      | `https://space.paradiseperkasa.com/auth/oidc/.well-known/jwks.json`            |
| Logout    | `https://space.paradiseperkasa.com/auth/oidc/logout/`                          |
| Revoke    | `https://space.paradiseperkasa.com/auth/oidc/revoke_token/`                    |

Read the endpoints from the discovery document rather than hard-coding them.

- Flow: authorization code with PKCE (`S256`). PKCE is required; requests
  without it, and `plain` challenges, are refused. Implicit and password grants
  are off.
- Client: confidential. Send the secret with HTTP Basic (`client_secret_basic`)
  or in the form body (`client_secret_post`).
- Scopes: `openid profile email`.
- ID tokens are signed RS256. The `kid` in the header matches the JWKS.
- Authorization responses carry `iss` (RFC 9207). Check it equals the issuer.

## Claims

Both the ID token and `/userinfo` carry:

| Claim                     | Meaning                                                               |
| ------------------------- | --------------------------------------------------------------------- |
| `sub`                     | Space user id (UUID). Stable; key your users on this, never on email. |
| `email`, `email_verified` | Space email.                                                          |
| `name`                    | Full name (falls back to the display name).                           |
| `preferred_username`      | Space display name.                                                   |
| `picture`                 | Avatar URL, only when the person has one.                             |
| `role`                    | This app's role: one of the app's own role keys (see below).          |

The `role` value is a key from the app's role catalogue in God Mode, for
example `admin` or `member` for the six original apps, or `superadmin`, `admin`,
`pic` or `user` for pm-asset. Treat any value your app doesn't know as the
lowest role it has, and never as a higher one: a role key can be added in God
Mode before the app learns about it.

Stamp history entries from these claims, for example:

```json
{ "by": { "id": "<sub>", "name": "<name>", "email": "<email>" } }
```

## The sign-in screen

Someone who is not signed in to Space lands on the Space sign-in page. When the
request comes from an app, that page belongs to the app. The heading reads
"Sign in to <name>", the browser tab says the same, and the left panel shows the
app's logo, name, one-line description and address instead of the Task Tracker
slides. The sign-up link is hidden, because app accounts come from Space admins.

- **Name and description** are set per app in God Mode, Sign-in & access, Apps.
- **Logo.** Serve your logo as SVG at `<base_url>/favicon.svg`, without sign-in.
  Space fetches it server-side, keeps it for 6 hours, and serves it from
  `/auth/oidc/apps/<slug>/logo.svg` with a `sandbox` CSP. The browser only talks
  to Space, so the logo loads outside the office even when the app itself is
  office-only. If the fetch fails or the file isn't SVG, the screen shows the
  first letter of the name.
- The page learns which app is asking from
  `GET /auth/oidc/lanjut/<token>/app/`, a public endpoint that returns the
  app's slug, name, description, logo path and base URL. Reading it doesn't use
  up the sign-in token.

## Roles, revocation and the one-hour window

Access lives in Space, not in the app. Space works out a person's role for an
app like this:

1. Space account deactivated, or app turned off: no access.
2. The person has an override for this app in God Mode: that role (one of the
   app's keys, or no access).
3. Otherwise the app's default role (one of the app's keys, or no access).
4. A key that is not in the app's catalogue any more is never sent. The person
   gets no access, and does not fall back to the default. God Mode refuses to
   delete a role while it is in use, so this only happens if someone edits the
   database by hand.

So everyone who joins Space later can use the apps with the default role with
nobody doing anything, and deactivating someone's Space account shuts them out
of every app at once.

### Role catalogue

Each app defines its own roles in God Mode: an ordered list of a **key** and a
**label**, for example `superadmin` "Superadmin", `pic` "PIC". The key is what
the app receives in the `role` claim. Rules:

- Keys are 1 to 32 characters: lowercase letters, digits, `_` and `-`, starting
  with a letter. They are unique per app.
- `none` is reserved. It is the built-in "No access" and is never a role key.
- A key can't be renamed once saved, because apps check it. The label can
  change any time.
- A role can't be deleted while it is the app's default role or anyone has it
  as an override. God Mode says which and how many people.
- The order is only for display. Put the most powerful role first.

Apps registered before 2.19.0 have two roles, `admin` "Admin" and `member`
"Member", so the claims they receive did not change.

Space checks this every time a token is issued or used: at the authorize
screen, at the code exchange, at every refresh and at every `/userinfo` call.

- Access tokens and ID tokens live **1 hour**. A role change reaches the app on
  the next refresh, so within an hour.
- Changing someone's role in God Mode, setting them to no access, or changing
  the app's default role also deletes the live tokens of everyone whose role
  changed, so `/userinfo` and refresh fail at once. The app drops its session,
  signs the person in again (silently, while Space is signed in) and gets the
  new role. People whose role did not change keep their tokens.
- Turning an app off in God Mode deletes every live token of that app.
- Refresh tokens rotate on each use and die 7 days after the last access token.
  Replaying an old refresh token revokes the whole chain.

An app that keeps its own session longer than an hour should refresh (or call
`/userinfo`) at least hourly and drop the session when that fails. That is how a
revoked person gets logged out of the app.

## No access

A signed-in Space user whose role works out to no access never gets a code. Space shows a plain
page: "You don't have access to <app>. Ask your admin." The app's callback is not
called. An inactive app behaves the same way for everyone.

Someone not signed in to Space is sent to the Space sign-in page and comes back
to the authorize step afterwards, then on to the app.

## Logout

Our apps sign out of **themselves only**. The app deletes its own session
cookie and sets a browser-session cookie `space_signed_out=1` (`Path=/`,
`HttpOnly`, `SameSite=Lax`, no expiry). The Space session stays alive, so the
person is still signed in to Space and to every other app.

Signing in is automatic while Space is signed in: an app with no session and no
`space_signed_out` cookie sends the browser straight to its `/api/auth/login`,
and Space answers without a prompt. When the cookie is set, the app shows a
"You're signed out" screen with a Sign in with Space button instead, so signing
out does not bounce the person straight back in. A successful callback deletes
the cookie. Closing the browser drops it too.

The end-session endpoint below still works, for an app that ever needs to end
the Space session as well:

```
https://space.paradiseperkasa.com/auth/oidc/logout/?id_token_hint=<id_token>&post_logout_redirect_uri=<registered uri>&state=<optional>
```

It signs the person out of Space too and redirects to
`post_logout_redirect_uri`, which must be registered for the app. Always send
`id_token_hint`; without it Space asks the person to confirm.

## Example: the whole flow in Python

Standard library plus `requests`. Run it, open the printed URL, sign in, then
paste the URL the browser lands on.

```python
import base64, hashlib, json, secrets, sys, urllib.parse
import requests

ISSUER = "https://space.paradiseperkasa.com/auth/oidc"
CLIENT_ID, CLIENT_SECRET = "<client id>", "<client secret>"
REDIRECT_URI = "https://inquiry.paradiseperkasa.com/auth/callback"

conf = requests.get(f"{ISSUER}/.well-known/openid-configuration", timeout=10).json()
verifier = secrets.token_urlsafe(48)
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
state, nonce = secrets.token_urlsafe(16), secrets.token_urlsafe(16)
print(conf["authorization_endpoint"] + "?" + urllib.parse.urlencode({
    "response_type": "code", "client_id": CLIENT_ID, "redirect_uri": REDIRECT_URI,
    "scope": "openid profile email", "state": state, "nonce": nonce,
    "code_challenge": challenge, "code_challenge_method": "S256",
}))
back = urllib.parse.parse_qs(urllib.parse.urlparse(input("Redirected to: ")).query)
if back.get("state") != [state] or back.get("iss") != [ISSUER]:
    sys.exit("state or iss mismatch")
token = requests.post(conf["token_endpoint"], auth=(CLIENT_ID, CLIENT_SECRET), timeout=10, data={
    "grant_type": "authorization_code", "code": back["code"][0],
    "redirect_uri": REDIRECT_URI, "code_verifier": verifier,
}).json()
claims = requests.get(conf["userinfo_endpoint"], timeout=10,
                      headers={"Authorization": f"Bearer {token['access_token']}"}).json()
print(json.dumps({"by": {"id": claims["sub"], "name": claims["name"], "email": claims["email"]},
                  "role": claims["role"]}, indent=2))
```

In a real app, verify the ID token (signature against the JWKS, `iss`, `aud` =
your client id, `exp`, and `nonce`) with your framework's OIDC library
(Authlib, `openid-client`, NextAuth, and so on) instead of calling `/userinfo` on
every request.

Refreshing, with curl:

```sh
curl -s -u "$CLIENT_ID:$CLIENT_SECRET" https://space.paradiseperkasa.com/auth/oidc/token/ \
  -d grant_type=refresh_token -d refresh_token="$REFRESH_TOKEN"
```

A `400 {"error": "invalid_grant"}` means the person lost access (or the token
expired or was replayed): end the app session.

## Registering an app (God Mode)

God Mode > Sign-in & access > Apps (`/god-mode/access/apps/`).

1. **Register app**: name, slug, base URL, redirect URIs (exact match, `https`
   only), post-logout URIs, default role, active. A new app starts with the
   roles Admin and Member. The client id and client secret show once. Copy the
   secret into the app's server config right away; Space only keeps a hash.
2. **Roles**: add, relabel, reorder and delete the app's roles. New rows take a
   key; saved keys are read-only. Saving replaces the whole list in one go
   (`PUT /api/instances/apps/<id>/roles/` with `{"roles": [{"key", "label"}]}`).
3. **Access**: pick the default role (any role, or No access). The list shows
   only overrides, grouped by role in catalogue order with No access last, not
   every Space account. Search a member to **Set role**, **Remove access** or
   **Reset to default**.
4. **Import CSV** (in Access): set many overrides at once, see below.
5. **Regenerate secret** if the secret leaks or is lost. The old one stops
   working immediately, so update the app at the same time.

An app cannot be turned on without at least one redirect URI. Every change
(app created or edited, roles changed, default role changed, secret
regenerated, override added, changed or reset, CSV import) appears in Logs >
Audit log.

### Importing roles from CSV

God Mode > Apps > Access > **Import CSV** takes a file or pasted text with one
person per line:

```csv
email,role
budi@paradiseperkasa.com,superadmin
sari@paradiseperkasa.com;PIC
```

- The header line is optional. Commas or semicolons both work (picked from the
  first line). Spaces around values are ignored.
- Emails match active Space accounts, ignoring case. Roles match the app's keys
  (not labels), ignoring case. `none` sets No access.
- **Preview** first. It shows who changes from what to what, how many already
  have that role, and lists unknown emails (no active account), unknown roles,
  emails listed twice (the last line wins) and broken lines. Nothing is written
  until you click **Apply**.
- Apply recomputes the preview against current data and writes each change
  through the same path as the Set role button: one audit entry per person
  (marked "CSV import"), plus one summary entry. Changed people lose their live
  tokens like any other role change.
- A line that asks for the role the person already has writes nothing, even
  when that role comes from the default. Rerunning the same file changes
  nothing.

The API behind it is `POST /api/instances/apps/<id>/access/import/` with
`{"csv": "<text>", "apply": false}` for the preview and `"apply": true` to
write. The file can be at most 1 MB and 5000 rows.

### Pre-registered apps

The six original apps are registered **inactive**, default role `member`, roles
Admin and Member, no overrides, by
`python manage.py daftarkan_aplikasi_internal` (safe to rerun; existing apps are
left alone). Their secrets are never printed: regenerate one in God Mode when
wiring the app.

**pm-asset** (PM Asset, `https://pm.paradiseperkasa.com`) is registered by
migration `0194_aplikasi_pm_asset` (and by the same command), so deploying
2.19.0 is enough. It comes in **inactive** with:

| Setting         | Value                                              |
| --------------- | -------------------------------------------------- |
| Roles, in order | `superadmin`, `admin`, `pic` "PIC", `user`         |
| Default role    | `user`                                             |
| Redirect URI    | `https://pm.paradiseperkasa.com/api/auth/callback` |
| Post-logout URI | `https://pm.paradiseperkasa.com/`                  |

Its secret is random and never shown. To switch it on: import the roles from
CSV, click **Regenerate secret** and put the secret in the app's config, then
turn the app on in **Edit**.

## Operator setup

1. Generate the signing key once and keep it with the other secrets:

   ```sh
   openssl genrsa -out oidc.pem 2048
   awk 'NF {printf "%s\\n", $0}' oidc.pem   # one line with literal \n
   ```

   Put the output in the api env as `OIDC_RSA_PRIVATE_KEY=...`. Without it every
   `/auth/oidc/` endpoint answers `503 oidc_not_configured` and the rest of
   Space works as before. Changing the key invalidates ID tokens already issued.

2. The issuer defaults to `WEB_URL` + `/auth/oidc`. Set `OIDC_ISSUER` only if
   that is wrong for the public hostname.
3. Run migrations (adds the `oauth2_provider` tables and the app/access tables),
   then `python manage.py daftarkan_aplikasi_internal`.

No proxy change is needed: Caddy already sends `/auth/*` to the api.
