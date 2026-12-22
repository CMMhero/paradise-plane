import { z } from "zod";
import { PLAZA_FEATURES } from "./features.ts";

/** Plaza roles. Space can send role keys Plaza does not know yet; those become `member`. */
export const Role = z.enum(["admin", "member"]).catch("member");
export type Role = z.infer<typeof Role>;

/** `GET /api/me` when signed in. */
export const SessionUser = z.object({
  sub: z.string(),
  email: z.string(),
  /** Full name, falling back to the display name. */
  name: z.string(),
  /** The short name the person goes by in Space. Missing from servers older than 2.41. */
  display_name: z.string().optional(),
  avatar_url: z.string().nullable(),
  role: Role,
});
export type SessionUser = z.infer<typeof SessionUser>;

/**
 * `GET /api/me` when signed in: the session user plus the Plaza areas that are on for this caller
 * (`features`, known keys only; every key when the token has no `features` claim).
 */
export const Me = SessionUser.extend({ features: z.array(z.string()).default([...PLAZA_FEATURES]) });
export type Me = z.infer<typeof Me>;

/**
 * `GET /api/me` (and any guarded `/api` route) when not signed in. `signed_out` is true after
 * an explicit sign-out, so the app shows a sign-in button instead of signing in again silently.
 */
export const Unauthenticated = z.object({
  error: z.literal("unauthenticated"),
  signed_out: z.boolean(),
});
export type Unauthenticated = z.infer<typeof Unauthenticated>;
