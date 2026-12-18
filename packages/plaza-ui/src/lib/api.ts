import { SessionUser, Unauthenticated } from "@plaza/contracts";
import { apiFetch, apiUrl } from "./api-client";

export class UnauthenticatedError extends Error {
  override name = "UnauthenticatedError";
  readonly signedOut: boolean;

  constructor(signedOut: boolean) {
    super("unauthenticated");
    this.signedOut = signedOut;
  }
}

export async function fetchMe(): Promise<SessionUser> {
  const response = await apiFetch("/me", { headers: { Accept: "application/json" } });
  if (response.status === 401) {
    throw new UnauthenticatedError(Unauthenticated.parse(await response.json()).signed_out);
  }
  if (!response.ok) throw new Error(`GET /api/me returned ${response.status}`);
  return SessionUser.parse(await response.json());
}

export function signInUrl(returnTo: string): string {
  return apiUrl(`/auth/login?return_to=${encodeURIComponent(returnTo)}`);
}
