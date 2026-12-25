import { z } from "zod";

/**
 * Quests and secrets (2.48), as the browser gets them. What a hidden quest asks, and what an unfound secret is,
 * lives on the server alone (`apps/server` `modules/quests`): until it is found only its hint is sent. No XP and
 * no coins: a finished quest opens its pet (`questCode` in collection-unlocks.ts) and nothing else.
 */

export const QuestStep = z.object({
  text: z.string(),
  have: z.int().nonnegative(),
  need: z.int().positive(),
});
export type QuestStep = z.infer<typeof QuestStep>;
export const stepDone = (step: Pick<QuestStep, "have" | "need">): boolean => step.have >= step.need;

export const Quest = z.object({
  /** `hidden`: not started, and only `hint` says anything. */
  state: z.enum(["hidden", "open", "done"]),
  hint: z.string(),
  title: z.string().nullable(),
  story: z.string().nullable(),
  /** The pet it opens. */
  pet: z.string().nullable(),
  steps: z.array(QuestStep),
  done_at: z.iso.datetime().nullable(),
});
export type Quest = z.infer<typeof Quest>;

export const FoundSecret = z.object({
  /** Its achievement, for the medal. */
  code: z.string(),
  name: z.string(),
  /** What it was. */
  what: z.string(),
  at: z.iso.datetime(),
  /** How many people found it, you among them. */
  people: z.int().positive(),
});
export type FoundSecret = z.infer<typeof FoundSecret>;

export const LobbyQuests = z.object({
  /** Places of the tour you have used (`GUIDE_PLACES` and `GUIDE_THINGS` ids). */
  used: z.array(z.string()),
  /** Pipo may still offer you his tour: you have not answered yet. */
  offer: z.boolean(),
  quests: z.array(Quest),
  secrets: z.array(z.object({ hint: z.string(), found: FoundSecret.nullable() })),
  /** Pets whose quest is finished and whose welcome was not shown yet. */
  welcome: z.array(z.string()),
});
export type LobbyQuests = z.infer<typeof LobbyQuests>;

/** The welcome of a pet was shown: not again. */
export const QuestWelcomed = z.object({ pet: z.string().min(1).max(40) });
