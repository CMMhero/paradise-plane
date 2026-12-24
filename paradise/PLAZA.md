# Connecting Paradise Plaza

Paradise Plaza is the productivity and gamification service (focus timer,
streaks, XP, badges, daily games). Staff use it inside Space. The Plaza server
is a separate process with its own database and its own repo
(`CMMhero/paradise-plaza`), but it is reached at
`https://space.paradiseperkasa.com/plaza/` through the Space proxy, and its UI
is built into Space from a copied package. There is no
`plaza.paradiseperkasa.com`.

Space and Plaza talk in four ways, and this page covers the Space side of each:

1. Space web asks `GET /api/plaza/token/` for a short-lived token and sends it
   to Plaza as `Authorization: Bearer` (Contract 4).
2. Space sends issue and comment events to Plaza through a workspace webhook.
3. Plaza calls a small signed API on Space, `/api/internal/plaza/`, to read
   people and work items and to log focus time.
4. The proxy routes `/plaza/*` and `/@<handle>` to the Plaza server.

Plaza's own Sign in with Space (OIDC) login still exists, but only as a
developer fallback. It stays off in production.

The design and the Plaza side live in the Plaza repo, `docs/ARCHITECTURE.md`.

## Operator setup, once

Do these in order. Each step works without the next one.

### 1. Register Plaza and pick its admins

Plaza is in the list of `python manage.py daftarkan_aplikasi_internal`. Run it
in the api container after the deploy that ships 2.25.0:

```sh
docker exec api python manage.py daftarkan_aplikasi_internal
```

It registers Plaza (slug `plaza`) inactive, with the roles `admin` and
`member`, default role `member`, redirect URI
`https://space.paradiseperkasa.com/plaza/api/auth/callback` and post-logout URI
`https://space.paradiseperkasa.com/plaza/`. Apps already registered are left
alone, so rerunning it is safe. The one exception is a Plaza registration that
still has the old `https://plaza.paradiseperkasa.com` addresses. The command
swaps those for the `/plaza` ones and keeps any other URI added in God Mode.

The registration is where Plaza roles live. In God Mode > Sign-in & access >
Apps > Paradise Plaza, set **admin** as an override for the people who run
events, holidays and radio moderation. Everyone else gets `member` from the
default. The Contract 4 token reads these roles whether or not the app is
turned on.

Leave the app turned off in production. Turning it on only enables Plaza's
developer fallback login (OIDC). If you do that on a dev setup, click
**Regenerate secret** and put the client id and secret in Plaza's env;
`paradise/SSO.md` has the rest of that flow.

Plaza keys its users on the `sub` claim. It is the Space user id
(`str(User.id)`, a UUID), the same value the internal API returns as `sub`.

### 2. Turn on the internal API

God Mode > Integrations > Paradise Plaza.

1. **Key ID**: leave `plaza` unless you are rotating keys.
2. **Secret**: click **Generate secret**, then **Save**. The secret is stored
   encrypted and shown masked, like the Claude key. Copy it into Plaza's env
   together with the key ID.
3. **Plaza URL**: `https://space.paradiseperkasa.com/plaza`.
4. Turn on **Connected** and save.

While the switch is off, or the key ID or secret is empty, every
`/api/internal/plaza/` route and `GET /api/plaza/token/` answer 404. Changing the secret takes effect on
the next request, so update Plaza at the same time. Every save appears in
Logs > Audit log, with the secret hidden.

### 3. Register the webhook

In Space, open the company workspace, then Settings > Webhooks > Add webhook:

- URL: `https://space.paradiseperkasa.com/plaza/hooks/space`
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
`space.paradiseperkasa.com` resolves to a private IP from the api container
(split DNS in the office), add it to `WEBHOOK_ALLOWED_HOSTS` in the api env. After five failed
retries Space turns the webhook off and emails whoever created it; turn it back
on from the same screen.

### 4. Point the proxy at the Plaza server

The proxy (`apps/proxy/Caddyfile.ce`) sends `/plaza`, `/plaza/*` and
`/@<handle>` to the address in `PLAZA_UPSTREAM`, with the path unchanged
(Plaza runs with `BASE_PATH=/plaza`). WebSockets (`/plaza/ws`) and long
streams such as the radio pass through without buffering. The proxy drops
the `Cookie` header on the way to Plaza and `Set-Cookie` on the way back, so
the Plaza server never receives the Space session cookie and can't set cookies
on the Space domain. Plaza authenticates with the Bearer token only. This is
server-side isolation only: Plaza's browser code runs on Space's origin, so a
script bug in Plaza is a script bug in Space. Review Plaza UI changes with the
same care as Space's own. While
`PLAZA_UPSTREAM` is empty, which is the default, those paths answer 404 and
the rest of Space is unaffected.

The proxy is itself a container, so `127.0.0.1` inside it is the proxy, not
the host. The Plaza README's `reverse_proxy 127.0.0.1:3000` works only for a
Caddy running on the host. With Plaza's compose file publishing port 3000 on
the host's `127.0.0.1`, the proxy container can't reach it, and
`host.docker.internal` doesn't help either: a port published on `127.0.0.1`
ignores traffic from the Docker bridge. Tested on the dev box, both attempts
failed and a shared Docker network worked. So the Plaza container joins
Space's compose network and the proxy calls it by name.

Once the Plaza server runs on the `space` host:

1. Attach the Plaza server container to Space's compose network under the
   name `plaza`. Find the network with
   `docker inspect proxy --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}'`
   (for a project in `~/paradise-app` it should be `paradise-app_default`), then
   either add it to Plaza's `docker-compose.yml` as an external network with
   alias `plaza`, or run
   `docker network connect --alias plaza <network> <plaza server container>`.
   The `docker network connect` form doesn't survive a recreate of the Plaza
   container, so prefer the compose change.
2. Add `PLAZA_UPSTREAM=plaza:3000` to `~/paradise-app/.env`. The path is
   forwarded as is (`/plaza/...`), matching Plaza's `BASE_PATH=/plaza`. Don't
   strip the prefix.
3. Recreate the proxy once:

   ```sh
   docker compose -f docker-compose.yml -f docker-compose.ghcr.yml up -d --no-deps proxy
   ```

   `deploy.sh` only recreates the proxy when the Caddyfile changes, and
   setting this variable doesn't change it. Skipping this step leaves the
   routes at 404. Connections drop for about a second while the proxy
   restarts.

4. Check: `curl -sI https://space.paradiseperkasa.com/plaza/` should no longer
   answer 404, and `docker exec proxy wget -qO- http://plaza:3000/healthz`
   should answer from Plaza.

### 5. Plaza's own settings that point back at Space

These go in Plaza's env, not Space's. Space doesn't read them.

| Plaza variable     | Value                                                                  | Why                                                                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_URL`       | `https://space.paradiseperkasa.com`                                    | Plaza is served from Space's origin.                                                                                                                                                                                                    |
| `BASE_PATH`        | `/plaza` (the default)                                                 | Must match the proxy route, which keeps the prefix.                                                                                                                                                                                     |
| `SPACE_PLAZA_PATH` | `/<workspace slug>/plaza`, for the company workspace `/paradise/plaza` | Where Space shows Plaza's pages. Plaza puts it in pairing QR codes (`<SPACE_PLAZA_PATH>/standby/pair`) and other links to its pages. Unset, those links fall back to `/plaza/...`, which is the bare server, not the page inside Space. |
| `OIDC_ISSUER`      | `https://space.paradiseperkasa.com/auth/oidc`                          | Plaza checks Contract 4 tokens against `<issuer>/.well-known/jwks.json`.                                                                                                                                                                |
| `SPACE_API_URL`    | `https://space.paradiseperkasa.com/api/internal/plaza/`                | Contract 2.                                                                                                                                                                                                                             |
| `DEV_LOGIN`        | unset or `false`                                                       | The proxy strips cookies, so the dev login can't work through it anyway.                                                                                                                                                                |

`SPACE_PLAZA_PATH` follows the slug of the workspace where Space mounts Plaza
(`/:workspaceSlug/plaza/*`). Check the slug in the Space address bar before
setting it.

### 6. Plaza's full env at `e4d90c8`

Everything in Plaza's `.env.example` at the commit Space now carries. Required
means the server exits at startup without it. Secrets are 32+ random
characters (`openssl rand -base64 32`).

| Variable                                                           | Needed            | Value or note                                                                                                                                     |
| ------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_URL`                                                       | yes               | **`https://space.paradiseperkasa.com`**, see the Origin note below.                                                                               |
| `BASE_PATH`, `SPACE_PLAZA_PATH`                                    | yes               | `/plaza`, `/paradise/plaza` (step 5).                                                                                                             |
| `PORT`, `NODE_ENV`, `LOG_LEVEL`, `JOB_POLL_MS`                     | defaults          | `3000`, `production`, `info`, `1000`. `WEB_DIST_DIR` is set in the Docker image.                                                                  |
| `DATABASE_URL`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `PLAZA_PORT` | yes / defaults    | Plaza's own Postgres. Change the password from `plaza` in production.                                                                             |
| `SPACE_NETWORK`                                                    | yes               | Space's compose network, `paradise-app_default`. It must exist before `docker compose up` (step 4).                                               |
| `OIDC_ISSUER`, `OIDC_JWKS_URL`                                     | yes / optional    | Step 5. The JWKS URL defaults to `<issuer>/.well-known/jwks.json`.                                                                                |
| `DEV_LOGIN`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`                | `false` / empty   | Developer fallback only.                                                                                                                          |
| `SESSION_ENC_KEY`                                                  | yes               | `openssl rand -base64 32`. Changing it signs everyone out of Plaza's own sessions.                                                                |
| `SAP_LAB_SECRET`                                                   | yes in production | New. Keys SAP Lab item ids and shuffles. Changing it only reshuffles items.                                                                       |
| `DIRECTORY_MAX_DEACTIVATION_SHARE`                                 | optional          | Default `0.2`.                                                                                                                                    |
| `SPACE_WEBHOOK_SECRET`                                             | yes               | The `plane_wh_...` secret from step 3, 16+ characters.                                                                                            |
| `SPACE_API_URL`, `SPACE_API_KEY_ID`, `SPACE_API_SECRET`            | yes               | Step 2.                                                                                                                                           |
| `ANTHROPIC_API_KEY`                                                | optional          | Without it finished items take their estimate (or weight 2).                                                                                      |
| `STANDBY_LOGO_URL`                                                 | optional          | Logo for the Standby widget.                                                                                                                      |
| `COMPANY_URL`                                                      | optional          | New. Footer link on public profile pages. Default `https://paradiseperkasa.com`.                                                                  |
| `PROFILE_RESERVED_HANDLES`                                         | optional          | New. Extra handles nobody may pick, comma-separated.                                                                                              |
| `REALTIME_BUS`                                                     | optional          | New. `local` (default) for one server process, `postgres` to let a second one join.                                                               |
| `REALTIME_MAX_SOCKETS_PER_IP`                                      | optional          | New. Default `2000`. The office can reach Plaza as one address, so leave it high.                                                                 |
| `LOBBY_BLOCKED_WORDS`                                              | optional          | New. Extra words the lobby chat filter masks.                                                                                                     |
| `RADIO_ENABLED`                                                    | optional          | New. Global radio kill switch, default `true`.                                                                                                    |
| `COMPOSE_PROFILES`                                                 | for radio         | New. Set to `radio` so docker compose starts the stream worker.                                                                                   |
| `RADIO_WORKER_URL`, `RADIO_WORKER_SECRET`                          | for radio, both   | New. `http://plaza-radio:8080` and a shared secret. The server reaches the worker on the compose network, not through Caddy. Set both or neither. |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`                       | optional, both    | New. Lets the worker read Spotify links through the Web API.                                                                                      |

**Origin check for realtime.** The lobby hub at `/plaza/ws` compares the
`Origin` header of the upgrade request with the origin of Plaza's `PUBLIC_URL`.
Browsers inside Space send `https://space.paradiseperkasa.com`, so `PUBLIC_URL`
must be exactly `https://space.paradiseperkasa.com` (scheme and host, no path,
no trailing slash). Any other value, such as an old `plaza.` host or a
`http://` address, makes every WebSocket handshake fail while the rest of
Plaza keeps working.

**Proxy.** No Caddyfile change was needed for the new modules. The `/plaza`
block already passes the WebSocket upgrade, uses `flush_interval -1` so
`/plaza/radio/<station>/stream` is not buffered, holds open sockets across a
`caddy reload` (`stream_close_delay 5m`) and strips `Cookie` and `Set-Cookie`.

## Signing in to Plaza from Space (Contract 4)

`GET /api/plaza/token/` with the normal Space session cookie. Space web calls
it and sends the token to `/plaza/api/*` as `Authorization: Bearer <token>`,
refreshing a minute or two before `expires_at`.

```json
{ "token": "<JWT>", "expires_at": "2026-12-18T02:10:00+00:00" }
```

The token is a JWT signed RS256 with the same key as Space's OIDC ID tokens
(`OIDC_RSA_PRIVATE_KEY`). Its header is the one ID tokens carry, so Plaza
verifies it with the existing JWKS at
`https://space.paradiseperkasa.com/auth/oidc/.well-known/jwks.json`:

```json
header  { "typ": "JWT", "alg": "RS256", "kid": "<JWK thumbprint, as in the JWKS>" }
claims  {
  "iss": "https://space.paradiseperkasa.com/auth/oidc",
  "aud": "plaza",
  "sub": "<str(User.id), same as the OIDC sub and Contract 2>",
  "role": "admin" | "member",
  "iat": 1797552000,
  "exp": 1797552600,
  "jti": "<32 hex chars, new per token>",
  "features": ["arena", "games", "radio"],
  "view_as": true
}
```

- `view_as` is only present, and always `true`, when a Super Admin is in a
  God Mode "View as" session. `sub` is then the member being viewed. Plaza must
  refuse every write for such a token, the way Space does.
- `features` lists the keys of the Plaza features that are switched on in God
  Mode > Integrations > Paradise Plaza (`arena`, `games`, `sap-lab`, `focus`,
  `notes`, `lobby`, `radio`, `display`, `profiles`; setting
  `PLAZA_FEATURE_<KEY>`, only `0` turns one off). An empty list means all off.
  Plaza enforces it on its server; Space uses it to hide menus. A token
  without the claim (older Space) means all on. The token response repeats it.
- `role` comes from the Paradise Plaza app in God Mode > Sign-in & access >
  Apps. The person's override wins, otherwise the app's default applies. A role Plaza doesn't
  know becomes `member`, and so does everyone when the app isn't registered.
  The app's on/off switch doesn't matter here.
- Plaza must check the signature, `iss`, `aud` and `exp`, and still check that
  the member is active through Contract 2. The token is good for 10 minutes and
  Space can't revoke it early.

Answers other than 200, all with `Cache-Control: no-store`:

| Status                    | When                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- |
| 401 or 403                | No session, or the Space account is deactivated.                                      |
| 403 `inactive_member`     | The account is not an active member of any workspace.                                 |
| 403 `no_access`           | God Mode sets this person (or the app default) to `none` for Plaza.                   |
| 403 `cross_origin`        | `Origin` is not Space's web address, or `Sec-Fetch-Site` is not `same-origin`/`none`. |
| 404                       | God Mode > Integrations > Paradise Plaza is off, or its key ID or secret is empty.    |
| 429                       | More than 30 tokens a minute for one account.                                         |
| 503 `oidc_not_configured` | `OIDC_RSA_PRIVATE_KEY` is missing or invalid.                                         |

Try it from a signed-in browser tab's console:

```js
await (await fetch("/api/plaza/token/", { credentials: "include" })).json();
```

## Kata Pipa answers in God Mode

Kata Pipa's answer list is a spoiler, so Plaza has no screen for it. God Mode >
Integrations > Paradise Plaza has a "Kata Pipa answers" card, closed until an
admin opens it, shown only while Plaza is on. The browser calls Space, never
Plaza, and needs no Plaza admin role:

| Endpoint                                      | Who                  | Does                                                                                                                                                                   |
| --------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/instances/plaza/kata-pipa-answers/` | Instance admins only | `{words, custom}` from Plaza. `custom` is false while Plaza uses its built-in list.                                                                                    |
| `PUT /api/instances/plaza/kata-pipa-answers/` | Instance admins only | `{words}`, 30 to 5000 different five-letter words. Checked in Space first, then saved in Plaza. Audit log entry "Kata Pipa answers" with counts only, never the words. |

Anonymous gets 401, any other account 403, and both 404 while Plaza is off.
For each call Space mints a Contract 4 token with the same key and issuer as
`/api/plaza/token/`, for the acting admin, with `role: "admin"`, the enabled
features and a 60 second life, and calls `<PLAZA_INTERNAL_URL>/api/games/kata-pipa/answers`
with `Authorization: Bearer`, a 5 second timeout and no redirects. Only the
word list and the `custom` flag come back to the browser.

`PLAZA_INTERNAL_URL` (God Mode > Integrations > Paradise Plaza > Internal
address, default `http://plaza:3000/plaza`) is how the api container reaches
Plaza. It is not `PLAZA_BASE_URL`: inside Space's containers the public host
resolves to the server's own address, so the call goes over the compose
network to the `plaza` alias from step 4, keeping the `/plaza` base path. When
Plaza is down or the address is wrong, the card says so and names the address.
Plaza answers 403 `inactive` for an admin its directory marks inactive, and
404 while Games is turned off in Features.

## The Collection, pack opening and gifts in God Mode (2.48)

God Mode > Integrations > Paradise Plaza mounts Plaza's own Collection, item shop and pack stages
(`PlazaStudio` from `@plaza/ui/studio`) on a pretend member that lives in the browser tab. Nothing is saved, paid or
sent. The catalog comes from `GET /api/instances/plaza/studio/`, which reads Plaza's
`GET /api/collection/admin/studio` server-side like the other admin calls; card pictures come straight from Plaza's
public address on the same origin (`/plaza/api/public/cards/...`).

"Send this pack" only fills in the Gift packs form; the preview and the confirm step stay. Gifts take the six card pack
sizes in any theme, and the item packs `wardrobe`, `gadget` and `style`, which have no theme. The daily pack stays a card
pack. Needs a Plaza server of the same release: an older one answers 404 for the catalog and 400 for an item pack.

## Getting the Plaza UI into Space

The Plaza repo builds the UI as `packages/plaza-ui`, which imports the shared
schemas in `packages/contracts` (`@plaza/contracts`). Space keeps a copy of
both in its own repo, so Space builds (CI and Docker) never need access to the
Plaza repo.

```sh
pnpm plaza:sync <git ref>   # branch, tag or commit SHA in CMMhero/paradise-plaza
```

The script (`paradise/bin/plaza-sync.mjs`) clones the Plaza repo with your
`gh` login and copies, from that commit:

| From the Plaza repo                                  | To Space                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| `packages/plaza-ui/{package.json,tsconfig.json,src}` | `packages/plaza-ui`                                         |
| `packages/contracts/{package.json,src}`              | `packages/plaza-contracts` (still named `@plaza/contracts`) |

It drops `devDependencies` and `scripts` from both `package.json` files, since
those use Plaza's pnpm catalog and tooling, and writes the full commit SHA to
`PLAZA_REF` in both folders. It refuses to run when either target has
uncommitted or untracked changes or when the ref starts with `-`. It stops
without touching anything when the ref or any listed entry doesn't exist, or
when the copied entries contain symlinks or submodules. Both copies are
written next to their targets and swapped in by rename, and a failed swap puts
the old copies back, so a failed run never leaves half a package. Then run
`pnpm install`, read the diff and commit both folders. Fix things in the Plaza
repo rather than in the copies, because the next sync overwrites them.

After dropping those, it adds Space's own `devDependencies` to the UI copy:
`@types/node`, `@types/react` and `@types/react-dom` from Space's catalog.
TypeScript looks for React's types next to the file that imports React, so
without them every Plaza file fails `check:types` in `apps/web`. The list is
`TAMBAH` in the script.

`PLAZA_REPO` overrides the source (a URL or a local path). Its test runs
against throwaway local repos: `node --test paradise/bin/plaza-sync.test.mjs`.

### Updating Plaza

1. `pnpm plaza:sync <ref>` (a Plaza branch, tag or commit SHA).
2. `pnpm install`. Plaza's dependencies use plain version ranges, so new ones
   resolve without touching Space's catalog. React, React DOM and React Router
   are peer dependencies and resolve to Space's own copies; check that
   `pnpm-lock.yaml` shows `packages/plaza-ui` on `react@18.3.1` and no second
   React.
3. `pnpm --filter web check:types`. A new Plaza area whose Lucide icon Space
   has not mapped fails here, in
   `apps/web/core/components/plaza/plaza-nav-icon.tsx`. Map it, and add
   `plaza.nav.<key>` to `paradise.json` in every locale (`pnpm --filter
   @plane/i18n check:sync`). Until then the sidebar shows Plaza's English label.
4. `pnpm --filter web build`, then commit `packages/plaza-ui`,
   `packages/plaza-contracts` and the lockfile together, as
   `chore(plaza): sync Plaza UI to <short sha>`.

## Plaza in Space's UI

Plaza has no app of its own for staff. Space web shows it. It has eight
areas: Home, Arena, Games, Focus, Lobby, Radio, Display and Profile. Related
pages (XP and the leaderboard under Arena, SAP Lab under Games, Notes under
Focus) are tabs inside their area.

- **Route.** `/:workspaceSlug/plaza/*` (`apps/web/app/routes/core.ts`, files in
  `app/(all)/[workspaceSlug]/(projects)/plaza/`). The layout is Space's
  header (breadcrumb Plaza, then the current area) and content area. The page
  lazy-loads `PlazaApp` from `@plaza/ui`, so Plaza's code and its
  dependencies (Radix, TanStack Query, its own Lucide) sit in their own chunk
  and Space's first load does not grow. `PlazaApp` renders its own nested
  routes under the splat with `basePath` `/<workspace>/plaza`.
- **Token.** `getToken` comes from `apps/web/core/lib/plaza-token.ts` through
  `apps/web/core/hooks/use-plaza.ts`. It calls `GET /api/plaza/token/` with
  Space's `APIService` (session cookie, same origin), keeps the token until 60
  seconds before it expires, and fetches a new one on `forceRefresh` (Plaza
  asks after a 401). The lifetime is read from the token's `iat` and `exp`,
  both server time, so a browser clock that is off does not cause a token per
  request. Concurrent callers share one request. Tests:
  `apps/web/tests/plaza-token.test.ts`.
- **Sidebar.** A Plaza group under the Workspace group lists the areas of
  `plazaNavFor(features)` (each area has an any-of `features` list; the area
  hides when none is on, Home always shows), with Space's own Lucide icons and `plaza.nav.<key>` labels. It
  is folded by default and opens by itself on a Plaza page. Plaza pages have
  no navigation of their own, so the areas have to be listed here; a single
  "Plaza" link would leave the other areas unreachable. Icons are mapped in
  `plaza-nav-icon.tsx` and every area needs a `plaza.nav.<key>` label in all 19 locales.
- **Profile card (Contract 3).** The member profile card (the popover on any
  avatar or name, and the profile page sidebar, both built from
  `MemberProfileDetails`) has a Plaza section under the contact details: up to
  three pinned badges (emoji, tooltip `name · SCH <tier>`), the streak
  (`🔥 N`, hidden at 0), the flange class chip (`Class 600`), a **View profile**
  link to `/<workspace>/plaza/profile/<handle or sub>` and, while the page is
  published, a **Public page** link (http(s) only, new tab). The data comes
  from `GET /plaza/api/public/users/<sub>/card`, a plain same-origin `fetch`
  without credentials (`apps/web/core/lib/plaza-card.ts`). `<sub>` is the
  Space user id, the same `str(User.id)` Plaza keys people on, so the card
  needs no serializer or endpoint change on Space. The request starts when the
  card opens and is cached per sub for 60 seconds (SWR, same as Plaza's
  `max-age`). The section stays hidden, with no message, while Plaza is not
  available to the viewer (`usePlazaAvailability` is not `available`), when
  Plaza answers 404 (inactive or unknown person) or any error, or when the
  answer has the wrong shape. A skeleton of the same height holds the space
  while the card loads. Not shown in God Mode's member card (apps/admin has no
  workspace to link into). Tests: `apps/web/tests/plaza-card.test.tsx`.
- **When Plaza is off.** The first token request decides. 404 (Plaza not set
  up in God Mode) or 403 `no_access`/`inactive_member` hides the sidebar group,
  and the route shows an empty state saying why. Any other failure (503, 429,
  network) keeps the group, and the page offers a retry.
- **Theme.** Plaza writes Space's Tailwind classes and reads Space's colour
  variables, so it follows the theme on its own. Space also passes
  `theme="dark"` or `"light"` from its resolved theme, and nothing for a
  custom theme. Space's Tailwind `@source` already covers `packages/**`,
  which includes `packages/plaza-ui/src`.
- **The area list.** The sidebar and the header import `plazaNav` from
  `@plaza/ui/nav`, a Vite alias (`apps/web/vite.config.ts`) for
  `packages/plaza-ui/src/data/nav.ts`, typed by
  `apps/web/app/types/plaza-ui-nav.d.ts`. Importing
  it from `@plaza/ui` put all of Plaza (about 450 KB) in the sidebar's chunk,
  which every workspace page loads. If Plaza moves that file, the build fails
  until the alias follows it.
- **Power K and God Mode search.** Power K lists every Plaza page, tab, game and
  action from `plazaDestinationsFor(features)` and `plazaActionsFor(features)`
  (same `nav.ts`, same feature gates as the sidebar), built in
  `power-k/config/navigation/plaza-model.ts`. A page added to Plaza appears there
  after `pnpm plaza:sync`; `tests/plaza-power-k.test.ts` fails when one is
  missing a command or an English title. "Play or pause the radio" calls
  `toggleRadio()` (loaded on use); the look, status and what's-new actions open
  the lobby with `?open=look|status|changelog`. God Mode's palette indexes every
  control on Integrations > Paradise Plaza from
  `apps/admin/components/settings/plaza-settings.ts`; the page puts the matching
  anchors on the controls (`tests/plaza-settings.test.ts` keeps both in step).
- **What's new in the lobby.** `hostLobbyTools.changelog(limit)` reads
  `GET /api/workspaces/<slug>/changelog/` (the Home widget's data) and is left
  out when `CHANGELOG_RELEASES_SHOWN` is 0, so the lobby screen stays dark.
- **Lobby inbox.** `hostLobbyTools.inbox` and friends (same adapter) serve the
  lobby's Inbox panel and the unread badge on the in-world mailbox. They use
  `WorkspaceNotificationService` with the person's own session: the list is
  `users/notifications/` (all, `read=false`, `mentioned=true` or `type=assigned`,
  never archived or snoozed, 50 rows), the count is `notifications/unread/`,
  read/unread, archive, snooze and mark-all-read hit the same endpoints as the
  Notifications page. Listing marks nothing read; opening an item in the panel
  does. Item links reuse the Notifications page rules (`/browse/KEY-n/`, chat,
  cross-division, intake falls back to `/notifications/`). Plaza must be synced
  for the new `HostLobbyTools` members before this type-checks.
- **Lobby Screen and file share.** `useLobbyScreen` (`lobby-screen.ts`, pure
  parts in `lobby-screen-map.ts`, tests in `apps/web/tests/plaza-lobby-screen.test.ts`)
  adds `screenApps`, `resolveTab` and `nas` to `hostLobbyTools`. The internal
  apps come from `GET /api/users/me/apps/` (`plane/app/views/user/aplikasi.py`,
  test `test_aplikasi_saya.py`): active apps whose effective role is not
  `none` (the same `peran_dari` rule the SSO token uses), with slug, name,
  description, base URL, logo path and role, and nothing secret. Apps on
  Space's own origin (Plaza) are skipped. Space pages are offered with
  `frame: "never"` because nginx sends `X-Frame-Options: DENY`; the lobby shows
  "Open in a new tab" for them. Typed addresses are accepted only as a listed
  destination, a route under the current workspace, or a deep link on one of
  the person's apps' origins. `nas` exists only when the person has a role in
  `sap-export`: the browser calls SAP Export's `GET /api/nas/list` and
  `/api/nas/file` with `credentials: "include"` (its own `sap_export_session`
  cookie, `SameSite=Lax`, same site). That needs CORS for Space's origin on
  those two routes in SAP Export, which is not there yet; until then the
  listing fails as `unreachable` and the panel links to SAP Export's NAS page,
  while downloads (plain links) work. Plaza must be synced for the new members.
- **Lobby work tools.** The Plaza page passes `hostLobbyTools` to `PlazaApp`
  (`apps/web/core/components/plaza/lobby-tools.tsx`, mapping in
  `lobby-tools-map.ts`, tests in `apps/web/tests/plaza-lobby-tools.test.ts`).
  The lobby's wall screens draw the person's own work items
  (`user-issues`, open states), announcements (the `pengumuman` system channel,
  read with `tandai=0` so nothing is marked read), stickies and quick links;
  its Work panel creates work items (`IssueService.createIssue`), searches the
  Wiki (`wiki/search`, or recent page visits for an empty query), lists quick
  links and the department's open work (placement from `member-profile`,
  projects from `struktur-organisasi`, items from the workspace issue list
  filtered by those projects). The Work board panel lists work items from the
  workspace issue list (assigned to me by default, open states unless "Show
  done", one project or all), its columns use the project's states
  (`fetchProjectStates`), and a move or priority change goes through the
  project issue store's `updateIssue` (so the KEP-55 approval hold applies),
  then re-reads the item. A card is offered as movable only to its creator,
  an assignee or a Super Admin who is a project member/admin
  (`usePenilaiUbahTugas` without a project); everyone else edits from the
  detail. Opening a card mounts Space's own peek overview embedded in the
  panel (`LobbyWorkItemDetail`, `IssuePeekOverview embedIssue
  initialPeekMode="side-peek"`), so editing follows KEP-25 there too. The
  Wiki library reads pages with `LobbyWikiReader`, and the Focus Library's
  wiki bookshelf opens it. Everything runs in the person's browser with
  their Space session; Space's APIs decide access, and nothing goes to Plaza.
  Parts whose module is off in God Mode (Chat, Stickies, Quick links, Wiki)
  are left out and the lobby hides them. Strings: `plaza.lobby_tools.*`.
- **TypeScript.** Plaza's contracts import with `.ts` extensions, so
  `apps/web/tsconfig.json` sets `allowImportingTsExtensions` (it is `noEmit`
  already).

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
    "cover_url": "https://space.paradiseperkasa.com/api/assets/v2/static/.../",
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
`avatar_url` is null when there is no photo. `cover_url` is the person's Space
cover photo as an absolute URL, or null when they have none.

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
  "archived": false,
  "comments": [{ "by": "<sub>", "at": "2026-12-08T02:00:00+00:00", "text": "...", "is_bot": false, "has_media": true }],
  "worklogs": [{ "by": "<sub>", "at": "2026-12-08T03:00:00+00:00", "minutes": 45, "note": "..." }],
  "xp": {
    "description_has_media": false,
    "attachments": [{ "by": "<sub>", "at": "2026-12-08T02:00:00+00:00", "on": "comment" }],
    "link_count": 0,
    "approvals": [
      {
        "status": "approved",
        "requested_by": "<sub>",
        "requested_at": "2026-12-09T08:12:00+00:00",
        "by": "<sub>",
        "at": "2026-12-11T03:00:00+00:00",
        "note": "",
        "seconds_since_previous": 42.5,
        "review": {
          "since": "2026-12-09T07:12:00+00:00",
          "edits": [{ "field": "description", "words": 12 }],
          "links": 1
        }
      }
    ],
    "due_changes": [
      { "at": "2026-12-11T03:00:00+00:00", "by": "<sub>", "from": null, "to": "2026-12-09", "auto": true }
    ],
    "priority_changes": [{ "at": "2026-12-02T01:00:00+00:00", "from": "none", "to": "high" }],
    "started_at": "2026-12-02T01:00:00+00:00",
    "parent_id": null,
    "sub_issues": [{ "id": "...", "name": "Order the seal" }],
    "blocked_by": [{ "id": "...", "completed_at": null }],
    "update_days": ["2026-12-01", "2026-12-08"],
    "creator_month_items": 14
  }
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
- `comments` holds the newest 50 internal comments and `worklogs` the newest 30
  time logs with a note, both oldest first, text cut to 500 characters. `[]`
  when there are none, never null. System comments have `by: null`.
- `xp` holds the raw facts Plaza's XP rules VX01_v2 read (`plane/plaza/fakta_xp.py`,
  since 2.43). Space judges nothing here: no weight, no lateness.
  - `due_changes` lists every due date change, oldest first. `auto` is true when
    Space set or moved the date itself as the item finished (KEP-41), so Plaza
    does not read it as a kept promise.
  - `approvals` lists every request, oldest first. `note` is the approver's note
    or rejection reason. `seconds_since_previous` is the time since that person's
    previous decision on any item, null for their first.
    `review` (since 2.47, null while pending) is what that person did to the item
    before deciding: `since` opens the window an hour before the request, never
    before five minutes after the item was written or before the previous decision
    on it. `edits` has one entry per field that ended up different (title,
    description, priority, dates, labels, assignees, parent, estimate); changes made
    and undone, state moves, the decision itself and automatic changes are left out.
    `words` counts the words added or removed in a title or description, null for
    other fields. `links` counts links they added. Plaza reads their comments and
    files from `comments` and `attachments` over the same window. Space does not
    record who opened a file.
  - `attachments` lists uploaded files (newest 30, oldest first) with who, when
    and where: on the `item`, in its `description` or in a `comment`. No names or
    links.
  - `started_at` is the first move into a started state, null when there was none.
  - `blocked_by` lists the items this one waits for.
  - `update_days` are the Asia/Jakarta days on which a person changed or commented
    on the item. Changes by the system and by bots do not count.
  - `creator_month_items` counts the items its creator made in the Asia/Jakarta
    month this one was made in.
  - A page of `issues/completed/` fetches all of this with a fixed number of
    queries, whatever its size.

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

**`GET issues/completed/`** lists every completed work item ever, archived ones
included, for Plaza's XP history backfill. Drafts and triage are left out. Rows
are ordered by `(completed_at, id)` and paged with a keyset cursor:
`?limit=<1..500>` (default 200), then `&after_at=<next.after_at>&after_id=<next.after_id>`
from the previous page. Both cursor fields must be sent together, or the request
answers 400. Each row has exactly the shape of `GET issues/<id>/`.

```json
{
  "results": [{ "id": "...", "ref": "ITSAP-42", "state_group": "completed", "...": "..." }],
  "next": { "after_at": "2025-03-01T02:00:00+00:00", "after_id": "..." }
}
```

`next` is null on the last page. The query string is part of the signature,
like every other query.

**`POST users/<sub>/pack-reminder/`** puts one "You have 4 packs to open" in that person's inbox:

```json
{ "packs": 4 }
```

It answers `{ "sent": true, "reason": null }`. `sent` is false with `reason: "off"` when the person switched Plaza off
(Settings, Notifications, "Paradise Plaza", column "In app"; directors have it off by default), and with
`reason: "recent"` when they had one in the last 7 days. So it is safe to repeat, and an unread older one is replaced.
The count must be a whole number from 1. An unknown, inactive or bot user answers 400, never 404: Plaza reads 404 as a
Space without this endpoint. Plaza decides when to ask: office hours on a day the person works, only while packs wait,
and not again after four reminders without a pack opened. Added in 2.48 (`apps/api/plane/utils/inbox_plaza.py`).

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

**`GET users/<sub>/work-year/?year=YYYY`** returns one person's work numbers for
one calendar year (Asia/Jakarta, `[1 Jan 00:00, 1 Jan next year 00:00)`), for
Plaza Wrapped. One call, a fixed set of grouped queries (no per-item or
per-person queries). Plaza asks only for the person whose Wrapped is open, and
the answer has no other person's name or id: department and division show
totals, the person's own share and a rank as plain numbers. 400 for a missing,
non-numeric or out-of-range `year` (2020 to next year), 404 for an unknown or
bot `sub`. The query string is part of the signature.

Counted work items include archived ones (finished items are auto-archived) and
leave out drafts and triage. Rules:

- `created`: items the person created, `created_at` in the year.
- `assigned`: items given to them, assignment `created_at` in the year.
  `by_state_group` is those items' status group today.
- `completed`: items assigned to them (at any time), in the `completed` group,
  `completed_at` in the year. `fastest` and `longest` are the shortest and
  longest time from created to completed among them.
- `on_time`: of the completed items that have a `target_date`, how many were
  completed on or before it (Jakarta date). `rate` is null without any.
- `approvals.requested`: approval requests where they were the requester,
  created in the year (`pending` still open). `approvals.decided`: requests they
  approved or rejected, decided in the year, with the mean hours from request to
  decision. Space has this flow (staff completion is held for a superior), so it
  is always present; zeros mean none.
- `comments`: comments they wrote in the year. `worklog`: time logs in the year.
- `rhythm`: an active day is a Jakarta date with at least one of: an item
  created, an item completed, a comment. `longest_streak` is the longest run of
  office days in a row; Saturday and Sunday count as the next Monday, so a
  weekend never breaks a run. `busiest_weekday` is 1 Monday to 7 Sunday and
  `busiest_month` 1 to 12, by number of those events; null when none.
- `organization.division` / `departments[]`: the placement from God Mode (same
  rules as `GET users/`), with `completed_items` (items completed in the year in
  the unit's projects), `my_completed` (those assigned to this person), `share`
  (`my_completed / completed_items`, null when 0), `rank` (1 + people with more
  completed items, null when this person has none) and `of` (people with at least
  one). At most 8 departments.

```json
{
  "year": 2026,
  "user_sub": "2f6b8c1a-9d3e-4f5a-8b7c-6d5e4f3a2b1c",
  "timezone": "Asia/Jakarta",
  "organization": {
    "level": "staff",
    "division": {
      "id": "...",
      "kode": "OPS",
      "nama": "Operations",
      "emoji": "🛠️",
      "completed_items": 120,
      "my_completed": 14,
      "share": 0.1167,
      "rank": 3,
      "of": 9
    },
    "departments": [
      {
        "id": "...",
        "nama": "Maintenance",
        "level": "staff",
        "project_id": "...",
        "completed_items": 60,
        "my_completed": 14,
        "share": 0.2333,
        "rank": 2,
        "of": 5
      }
    ]
  },
  "items": {
    "created": 22,
    "assigned": 31,
    "completed": 24,
    "by_state_group": { "backlog": 1, "unstarted": 3, "started": 2, "completed": 24, "cancelled": 1 },
    "first_created": { "ref": "PMP-3", "name": "...", "at": "2026-01-05T03:00:00+00:00" },
    "last_created": { "ref": "PMP-90", "name": "...", "at": "2026-12-15T03:00:00+00:00" },
    "fastest": { "ref": "PMP-7", "name": "...", "seconds": 3600, "completed_at": "..." },
    "longest": { "ref": "PMP-11", "name": "...", "seconds": 5184000, "completed_at": "..." },
    "on_time": { "rated": 20, "on_time": 17, "rate": 0.85 },
    "projects": { "count": 3, "top": [{ "id": "...", "name": "Pump Board", "items": 18 }] }
  },
  "approvals": {
    "requested": { "total": 9, "approved": 7, "rejected": 1, "pending": 1 },
    "decided": { "total": 0, "approved": 0, "rejected": 0, "avg_hours": null }
  },
  "comments": 48,
  "worklog": { "entries": 12, "minutes": 480 },
  "rhythm": {
    "active_days": 96,
    "longest_streak": 11,
    "busiest_weekday": 3,
    "busiest_month": 5,
    "by_month": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    "by_weekday": [0, 0, 0, 0, 0, 0, 0]
  }
}
```

**`GET holidays/?year=`** always returns `[]`. Space has no store of office
holidays, so Plaza keeps its own list.

## Where the code is

- `apps/api/plane/plaza/autentikasi.py`: the God Mode settings, the signature
  and the DRF authentication class.
- `apps/api/plane/plaza/views.py` and `urls.py`: the Contract 2 endpoints.
- `apps/api/plane/plaza/wrapped.py`: `GET users/<sub>/work-year/` for Plaza Wrapped.
- `apps/api/plane/plaza/token.py`: `GET /api/plaza/token/` (Contract 4).
- `apps/proxy/Caddyfile.ce`: the `/plaza/*` and `/@*` routes.
- `paradise/bin/plaza-sync.mjs`: `pnpm plaza:sync`.
- `packages/plaza-ui`, `packages/plaza-contracts`: the copied Plaza UI. Never
  edit them here; change Plaza and sync.
- `apps/web/app/(all)/[workspaceSlug]/(projects)/plaza/`: the route.
- `apps/web/core/lib/plaza-token.ts`, `apps/web/core/hooks/use-plaza.ts`:
  the token cache and the availability check.
- `apps/web/core/components/workspace/sidebar/plaza-menu.tsx`: the sidebar group.
- `apps/admin/app/(all)/(dashboard)/plaza/`: the God Mode card and the Kata
  Pipa answers card.
- `apps/api/plane/license/api/views/kata_pipa.py`: the Kata Pipa answers proxy.
- Settings keys: `PLAZA_ENABLED`, `PLAZA_KEY_ID`, `PLAZA_SECRET` (encrypted),
  `PLAZA_BASE_URL`, `PLAZA_INTERNAL_URL` (no env seed). The env variables of the same names only seed them the
  first time `configure_instance` runs.

## Plaza copy history

- `ae25b57`: linear-time checks for trailing slashes, plain-text profile fields
  and reminder titles (CodeQL findings on PR #47). No new variables.
- `e4d90c8`: profiles, Pesan Bareng, the lobby (realtime hub `/plaza/ws`), SAP
  Lab, events, badges UI and radio. Needs `SAP_LAB_SECRET`, the radio and
  realtime variables, and `PUBLIC_URL` at Space's origin (step 6).
- `074f4cb`: first copy of the UI.

### Features, the navbar radio and Standby (2.27.0)

- **Features.** `usePlazaAvailability()` returns `features` (the token's
  claim, `undefined` when absent). `PlazaApp` takes it as `features` and the
  sidebar filters with `plazaNavFor`. The profile card checks
  `isPlazaFeatureOn(features, "profiles")`. Helpers: `apps/web/core/lib/plaza-features.ts`.
- **Navbar radio.** `PlazaRadioNavButton`
  (`apps/web/core/components/plaza/radio-nav-button.tsx`) mounts the lazy
  `RadioNavButton` from `@plaza/ui` in `TopNavigationRoot`, between the bell
  and the refresh button. The top bar is never unmounted between routes, so the
  one audio player keeps playing. It renders nothing unless Plaza is available
  and `radio` is on. It brings its own `PlazaRoot`; the popover is
  `max-w-[calc(100vw-2rem)]`, so it fits a 390 px phone.
- **Standby.** `/:workspaceSlug/plaza/standby` is a static route in the
  `(layar-penuh)` layout group, outside Space's chrome, rendering `PlazaStandby`.
  `standby/pair` and `standby/devices` still go through the splat.
- **Screensaver and new tab page.** `PlazaScreensaver`
  (`apps/web/core/components/plaza/screensaver.tsx`) is mounted once in the
  workspace layout, under `PenyediaPanggilan` so it can see call state, and so
  never on the Display route, login or God Mode. It runs only when Plaza is
  available and the `display` feature is on. `@plaza/ui/screensaver` is a Vite
  alias to Plaza's tiny entry (idle state machine, `paradise.screensaver`
  settings, hook). The Display loads on first show through
  `import("@plaza/ui")` and `mountPlazaScreensaver`, which gives it its own React
  root and memory router. The new tab extension is served by Plaza
  (`GET /plaza/api/standby/newtab-extension.zip`); it needs `SPACE_PLAZA_PATH`
  to point at the right workspace slug, or the new tab opens the bare server path.
- **Deploy order.** Plaza first (migrations `0014_radio_rooms` and `0015_board_layout`, `features`
  claim), then Space. Radio worker env: `RADIO_MAX_LIVE_ROOMS` (default 3),
  `RADIO_ROOM_IDLE_MINUTES` (default 10).

### One home, themed Display, lobby v2 (2.28.0)

- **Deploy order.** Plaza first (`54ab886`, migrations `0016_profile_look` and
  `0017_lobby_v2`), then Space. Optional Plaza env: `PROFILE_AVATAR_ORIGINS`
  (extra hosts allowed for public profile photos) and `LOBBY_PHOTO_ORIGINS`
  (the same for the lobby face).
- **Home.** `apps/web/core/components/home/root.tsx` renders `PlazaHomeBoard`
  with Space's own widgets as `hostWidgets` (ids `host:<key>`, sizes in Plaza's
  `packages/contracts/src/widgets.ts`). Without Plaza, the old widget list shows.
- **Features claim.** `notes` is gone from the key list; a stored
  `PLAZA_FEATURE_NOTES` row and an old claim naming it are ignored.
- **Top bar.** `LobbyPresence` sits beside `RadioNavButton`; the screensaver
  overlay mounts once in the workspace layout (`paradise.screensaver` in
  localStorage, off by default).
- **Plaza copy.** `packages/plaza-ui/PLAZA_REF` is `54ab886`.
