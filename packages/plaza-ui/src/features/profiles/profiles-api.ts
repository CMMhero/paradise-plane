import { OwnProfile, ProfileAudit, ProfileView, type ProfileSettings } from "@plaza/contracts";
import { z } from "zod";
import { readAppearance } from "../../lib/appearance";
import { apiJson } from "../common/http";

const Nothing = z.undefined();

export const OWN_PROFILE_KEY = ["profiles", "me"] as const;
export const profileKey = (key: string) => ["profiles", "view", key] as const;
export const PROFILE_AUDIT_KEY = ["profiles", "audit"] as const;

export const fetchOwnProfile = () => apiJson(OwnProfile, "/profiles/me");
/**
 * Every save and publish carries the owner's current Space look (read from `<html>`), so the public
 * page wears what their Space looks like now. The server whitelists it and keeps it with the profile.
 */
export const saveProfile = (settings: ProfileSettings) =>
  apiJson(OwnProfile, "/profiles/me", { method: "PUT", body: { ...settings, appearance: readAppearance() } });
export const publishProfile = () =>
  apiJson(OwnProfile, "/profiles/me/publish", { method: "POST", body: { appearance: readAppearance() } });
export const unpublishProfile = () => apiJson(OwnProfile, "/profiles/me/unpublish", { method: "POST" });

export const fetchProfile = (key: string) => apiJson(ProfileView, `/profiles/${encodeURIComponent(key)}`);
export const takedownProfile = (sub: string, reason: string) =>
  apiJson(Nothing, `/profiles/${encodeURIComponent(sub)}/takedown`, { method: "POST", body: { reason } });
export const releaseProfile = (sub: string) =>
  apiJson(Nothing, `/profiles/${encodeURIComponent(sub)}/release`, { method: "POST" });
export const fetchProfileAudit = () => apiJson(ProfileAudit, "/profiles/audit");

/** What to tell the person for an error code from the profile routes. */
export function profileErrorText(code: string | null): string {
  switch (code) {
    case "needs_slug":
      return "Your page address is still being set up. Try again in a minute.";
    case "held":
      return "An admin unpublished your page. An admin has to allow publishing again.";
    case "read_only":
      return "You're viewing as someone else, so nothing can be changed.";
    case "inactive":
      return "Your account is not active.";
    case "not_found":
      return "That profile isn't available.";
    default:
      return "Something went wrong. Try again.";
  }
}
