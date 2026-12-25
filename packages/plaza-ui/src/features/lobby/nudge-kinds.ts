import type { RoomObject } from "@plaza/contracts";

/** Which small things answer whoever passes or taps them, and how (nudge.ts). */
export type Answer = {
  /** It hangs from its top, or stands on its foot. */
  from: "top" | "foot";
  /** How far it leans, radians, when somebody passes; a tap gives twice that. */
  give: number;
  /** Springs: how fast it swings and how soon it is quiet. */
  stiff: number;
  damp: number;
  /** Paper: it trembles as it settles. */
  paper?: boolean;
  /** Now and then a corner of paper or a leaf comes off. */
  sheds?: "paper" | "leaf";
};
const hung = (give: number, sheds?: Answer["sheds"]): Answer => ({
  from: "top",
  give,
  stiff: 60,
  damp: 2.6,
  ...(sheds && { sheds }),
});
const paper = (give: number, sheds?: Answer["sheds"]): Answer => ({
  from: "foot",
  give,
  stiff: 170,
  damp: 9,
  paper: true,
  ...(sheds && { sheds }),
});
const stood = (give: number, stiff = 210, damp = 7): Answer => ({ from: "foot", give, stiff, damp });

const ANSWERS: Readonly<Record<string, Answer>> = {
  "prop:painting": hung(0.1),
  "prop:wallcalendar": hung(0.09, "paper"),
  "prop:tips": hung(0.05),
  "prop:firstaid": hung(0.08),
  "prop:sanitizer": hung(0.07),
  "clock:analog": hung(0.09),
  "clock:digital": hung(0.03),
  "prop:paperstack": paper(0.22, "paper"),
  "prop:stickypad": paper(0.16),
  "prop:calendar": paper(0.2),
  "prop:inbox": paper(0.1, "paper"),
  "prop:book": stood(0.1),
  "prop:miniplant": stood(0.24, 110, 5),
  "prop:gnome": stood(0.16, 90, 4),
  "prop:snowglobe": stood(0.1),
  "prop:piggy": stood(0.1),
  "prop:candyjar": stood(0.08),
  "prop:deskphone": stood(0.06),
  "prop:radio": stood(0.08),
  "prop:sanitizerstand": stood(0.07, 120, 5),
  "prop:globe": stood(0.1, 100, 4.5),
  "prop:bathduck": stood(0.2, 120, 4),
  "prop:mailbox": hung(0.04),
};
export const NUDGY_KINDS = Object.keys(ANSWERS);
/** Asked for every object, every frame: found once per object. */
const known = new WeakMap<object, Answer | null>();
export function answerOf(o: Pick<RoomObject, "kind" | "bind">): Answer | undefined {
  let answer = known.get(o);
  if (answer === undefined) known.set(o, (answer = ANSWERS[`${o.kind}:${o.bind}`] ?? null));
  return answer ?? undefined;
}
/** Drawn here every frame, not in the still room. */
export const isNudgy = (o: Pick<RoomObject, "kind" | "bind">): boolean => answerOf(o) !== undefined;
