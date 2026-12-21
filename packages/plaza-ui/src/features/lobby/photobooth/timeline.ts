import type { PhotoExpression, PhotoPerson, PhotoPose } from "@plaza/contracts";

type Entry = { at: number; pose: PhotoPose; expression: PhotoExpression };

/**
 * Who posed how, and when (server clock). Poses change during the countdown (between the shots of
 * a strip), and each shot must show what people had at the shutter, whatever their own clocks say:
 * every browser records changes with the server's stamp and reads the pose "as of" each shot's time.
 */
export class PoseTimeline {
  private readonly bySub = new Map<string, Entry[]>();

  /** Records `people` as they stand at server time `at`; only changes add an entry. */
  record(people: readonly PhotoPerson[], at: number): void {
    for (const person of people) {
      const entries = this.bySub.get(person.sub) ?? [];
      const last = entries[entries.length - 1];
      if (last && last.pose === person.pose && last.expression === person.expression) continue;
      // Stamps only move forward: a late message still counts from the time it is recorded.
      entries.push({ at: last ? Math.max(at, last.at) : at, pose: person.pose, expression: person.expression });
      this.bySub.set(person.sub, entries);
    }
  }

  /** `sub`'s pose as of server time `at`, or null when they were not there yet. */
  at(sub: string, at: number): { pose: PhotoPose; expression: PhotoExpression } | null {
    const entries = this.bySub.get(sub);
    if (!entries) return null;
    let found: Entry | null = null;
    for (const entry of entries) {
      if (entry.at <= at) found = entry;
      else break;
    }
    return found ?? entries[0] ?? null;
  }

  clear(): void {
    this.bySub.clear();
  }
}

/** `people` with their poses as of each shot time. People whose pose is unknown keep the one they have now. */
export function shotPeople<T extends PhotoPerson>(
  timeline: PoseTimeline,
  people: readonly T[],
  times: readonly number[],
): T[][] {
  return times.map((at) =>
    people.map((person) => {
      const then = timeline.at(person.sub, at);
      return then ? { ...person, pose: then.pose, expression: then.expression } : person;
    }),
  );
}
