import {
  DeviceUnauthorized,
  PairingClaim,
  PairingError,
  PairingRequest,
  PairingStarted,
  StandbyDeviceList,
  StandbyFeed,
  StandbySettings,
  type ApprovePairing,
  type LayoutProblem,
  type StandbyBoard,
  AutoEnter,
} from "@plaza/contracts";
import { z } from "zod";
import { readAppearance } from "../lib/appearance";
import { apiFetch } from "../lib/api-client";

/** What the tablet keeps between visits. Never a user session. */
export const DeviceCredentials = z.object({ deviceId: z.string(), token: z.string() });
export type DeviceCredentials = z.infer<typeof DeviceCredentials>;

const CREDENTIALS_KEY = "plaza-standby-device";
const FEED_KEY = "plaza-standby-feed";
const AUTO_KEY = "plaza-standby-auto";

function readJson<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage full: the tablet still works until reload.
  }
}

export const credentialsStore = {
  read: () => readJson(CREDENTIALS_KEY, DeviceCredentials),
  write: (value: DeviceCredentials | null) => writeJson(CREDENTIALS_KEY, value),
};

const CachedFeed = z.object({ key: z.string(), feed: StandbyFeed });

/**
 * The last feed, so a reload while offline still shows the board with its "as of" time. Keyed by
 * device or person, so one person never sees another's cached board on a shared browser.
 */
export const feedStore = {
  read: (key: string) => {
    const cached = readJson(FEED_KEY, CachedFeed);
    return cached?.key === key ? cached.feed : null;
  },
  write: (key: string, feed: StandbyFeed | null) => writeJson(FEED_KEY, feed ? { key, feed } : null),
};

/** The device token was refused: the tablet was unpaired and must pair again. */
export class DeviceGoneError extends Error {
  override name = "DeviceGoneError";
}

const send = (credentials: DeviceCredentials, path: string, init: RequestInit) =>
  apiFetch(`/public/standby/${credentials.deviceId}/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${credentials.token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });

/**
 * A device-token request. Another tab of this screen may have rotated the token since this one
 * read it, so a 401 retries once with the token now in storage before the pairing is given up.
 * Returns the credentials that worked, so the caller keeps using them.
 */
async function deviceRequest(credentials: DeviceCredentials, path: string, init: RequestInit = {}) {
  let used = credentials;
  let response = await send(used, path, init);
  const stored = credentialsStore.read();
  if (response.status === 401 && stored?.deviceId === used.deviceId && stored.token !== used.token) {
    used = stored;
    response = await send(used, path, init);
  }
  if (response.status === 401) {
    DeviceUnauthorized.parse(await response.json());
    throw new DeviceGoneError();
  }
  return { response, credentials: used };
}

/** The feed, and the credentials to use next: the rotated token when the server issued one. */
export async function fetchFeed(
  credentials: DeviceCredentials,
): Promise<{ feed: StandbyFeed; credentials: DeviceCredentials }> {
  const { response, credentials: used } = await deviceRequest(credentials, "feed");
  if (!response.ok) throw new Error(`feed returned ${response.status}`);
  const feed = StandbyFeed.parse(await response.json());
  return { feed, credentials: feed.rotated_token ? { ...used, token: feed.rotated_token } : used };
}

/**
 * The screen unpairs itself, as when it is paired again. A token that no longer works is fine.
 * The server answers 204 either way, so the caller cannot see a stale token fail: when another tab
 * of this screen stored a newer token for the same device meanwhile, that one is sent too.
 */
export async function unpairDevice(credentials: DeviceCredentials): Promise<void> {
  await send(credentials, "unpair", { method: "POST" }).catch(() => undefined);
  const stored = credentialsStore.read();
  if (stored?.deviceId === credentials.deviceId && stored.token !== credentials.token) {
    await send(stored, "unpair", { method: "POST" }).catch(() => undefined);
  }
}

export type SaveResult = { ok: true } | { ok: false; problems: LayoutProblem[] | null };

async function saveResult(response: Response): Promise<SaveResult> {
  if (response.ok) return { ok: true };
  if (response.status === 422) {
    const body = (await response.json()) as { problems: LayoutProblem[] };
    return { ok: false, problems: body.problems };
  }
  return { ok: false, problems: null };
}

export async function saveDeviceBoard(credentials: DeviceCredentials, board: StandbyBoard): Promise<SaveResult> {
  const { response } = await deviceRequest(credentials, "board", { method: "PUT", body: JSON.stringify(board) });
  return saveResult(response);
}

export async function startPairing(): Promise<PairingStarted> {
  const response = await apiFetch("/public/standby/pair", { method: "POST" });
  if (!response.ok) throw new Error(`pair returned ${response.status}`);
  return PairingStarted.parse(await response.json());
}

export async function claimPairing(secret: string): Promise<PairingClaim | null> {
  const response = await apiFetch("/public/standby/pair/claim", {
    method: "POST",
    headers: { Authorization: `Pairing ${secret}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`claim returned ${response.status}`);
  return PairingClaim.parse(await response.json());
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify(body),
});

export type PairingLookup = { ok: true; request: PairingRequest } | { ok: false; error: PairingError["error"] };

export async function fetchPairingRequest(code: string): Promise<PairingLookup> {
  const response = await apiFetch(`/standby/pairings/${encodeURIComponent(code)}`);
  if (response.ok) return { ok: true, request: PairingRequest.parse(await response.json()) };
  if (response.status === 404 || response.status === 410) {
    return { ok: false, error: PairingError.parse(await response.json()).error };
  }
  throw new Error(`pairing lookup returned ${response.status}`);
}

/**
 * Approving is the owner's moment to hand a paired screen their look: it has no Space session to
 * read it from later. The server keeps it for a personal screen and drops it for a room board.
 */
export async function approvePairing(code: string, body: ApprovePairing): Promise<PairingError["error"] | null> {
  const response = await apiFetch(
    `/standby/pairings/${encodeURIComponent(code)}/approve`,
    jsonInit("POST", { ...body, appearance: readAppearance() }),
  );
  if (response.ok) return null;
  if ([403, 404, 409, 410].includes(response.status)) return PairingError.parse(await response.json()).error;
  throw new Error(`approve returned ${response.status}`);
}

export async function fetchDevices() {
  const response = await apiFetch("/standby/devices", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`devices returned ${response.status}`);
  return StandbyDeviceList.parse(await response.json());
}

/** The owner saving a paired screen's board also refreshes the look that screen wears. */
export async function saveDeviceBoardAsUser(deviceId: string, board: StandbyBoard): Promise<SaveResult> {
  const withLook = { ...board, appearance: readAppearance() };
  return saveResult(await apiFetch(`/standby/devices/${deviceId}/board`, jsonInit("PUT", withLook)));
}

export async function revokeDevice(deviceId: string): Promise<void> {
  const response = await apiFetch(`/standby/devices/${deviceId}/revoke`, { method: "POST" });
  if (!response.ok && response.status !== 404) throw new Error(`revoke returned ${response.status}`);
}

/** Your own board over the normal session: no pairing on your own PC, laptop or phone. */
export async function fetchMyFeed(): Promise<StandbyFeed> {
  const response = await apiFetch("/standby/me/feed", { headers: { Accept: "application/json" } });
  if (response.status === 401) throw new DeviceGoneError();
  if (!response.ok) throw new Error(`my feed returned ${response.status}`);
  return StandbyFeed.parse(await response.json());
}

export async function saveMyBoard(board: StandbyBoard): Promise<SaveResult> {
  return saveResult(await apiFetch("/standby/me/board", jsonInit("PUT", board)));
}

/**
 * Auto enter for this browser. Set when someone saves a board here, so the same person can let
 * their desk PC enter Standby after 5 idle minutes while their laptop never does. Absent: the
 * board's own setting applies.
 */
export const autoStore = {
  read: () => readJson(AUTO_KEY, AutoEnter),
  write: (value: AutoEnter | null) => writeJson(AUTO_KEY, value),
};

export async function fetchMySettings(): Promise<StandbySettings> {
  const response = await apiFetch("/standby/me/settings", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`settings returned ${response.status}`);
  return StandbySettings.parse(await response.json());
}

/** On sign-out: the next person on this browser must not see the last board, even offline. */
export function clearStandbyCache(): void {
  writeJson(FEED_KEY, null);
}
