import type { SeasonBoard } from "@plaza/contracts";
import { PersonAvatar } from "./person-avatar";
import { cn } from "../../../lib/utils";

/** The month's season by flange class, highest class first. Read from the XP ledger; the XP page shows your own progress. */
export function SeasonView({ board }: { board: SeasonBoard }) {
  if (board.classes.length === 0) {
    return <p className="rounded-xl border bg-layer-1 p-5 text-14 text-secondary">Nobody has XP in this season yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {board.classes.map((group) => (
        <section
          key={group.flange_class}
          className="rounded-xl border bg-layer-1 p-5"
          aria-labelledby={`class-${group.flange_class}`}
        >
          <h3 id={`class-${group.flange_class}`} className="text-14 font-semibold">
            Class {group.flange_class}{" "}
            <span className="font-regular text-secondary">
              ({group.members.length} {group.members.length === 1 ? "person" : "people"})
            </span>
          </h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {group.members.map((person) => (
              <li
                key={person.sub}
                aria-current={person.is_me ? "true" : undefined}
                className={cn("flex items-center gap-3 rounded-lg px-2 py-1.5", person.is_me && "bg-accent-primary/10")}
              >
                <PersonAvatar name={person.name} url={person.avatar_url} size="sm" />
                <span className="min-w-0 flex-1 truncate text-14 font-medium">{person.name}</span>
                <span className="text-14 text-secondary tabular-nums">
                  {person.season_xp.toLocaleString("en-US")} XP
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
