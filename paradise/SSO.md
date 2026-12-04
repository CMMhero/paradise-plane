# Sign in with Space (SSO for internal apps)

Space is an OpenID Connect provider for our internal apps (yard-visualizer,
sap-material, tera, cipl-saipem, sap-export, inquiry). People sign in to an app
with their Space account. Every active Space account is a member of each app by
default; admins, and anyone who should be kept out, are set per app in Space God
Mode. Each app stamps the Space user on its own history log.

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
| `role`                    | This app's role: `admin` or `member`.                                 |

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
2. The person has an override for this app in God Mode: that role (`admin`,
   `member`, or no access).
3. Otherwise the app's default role. It is `member` unless an admin set it to
   no access.

So everyone who joins Space later can use the apps as a member with nobody
doing anything, and deactivating someone's Space account shuts them out of
every app at once.

Space checks this every time a token is issued or used: at the authorize
screen, at the code exchange, at every refresh and at every `/userinfo` call.

- Access tokens and ID tokens live **1 hour**. A role change reaches the app on
  the next refresh, so within an hour.
- Setting someone to no access in God Mode (or switching the app's default to
  no access) also deletes the live tokens of everyone who lost access, so
  `/userinfo` and refresh fail at once.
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
   only), post-logout URIs, default role (member or no access), active. The client id and client secret show once.
   Copy the secret into the app's server config right away; Space only keeps a
   hash.
2. **People**: the list shows only overrides (admins first, then people with no
   access, then explicit members), not every Space account. Search a member to
   **Make admin**, **Remove access**, or **Reset to default**. Removing access
   ends their app tokens at once.
3. **Regenerate secret** if the secret leaks or is lost. The old one stops
   working immediately, so update the app at the same time.

An app cannot be turned on without at least one redirect URI. Every change
(app created or edited, default role changed, secret regenerated, override
added, changed or reset)
appears in Logs > Audit log.

The six apps are pre-registered as **inactive**, default role `member`, no
overrides, by
`python manage.py daftarkan_aplikasi_internal` (safe to rerun; existing apps are
left alone). Their secrets are never printed: regenerate one in God Mode when
wiring the app.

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
