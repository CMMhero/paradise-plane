import { ZONES, type LobbyPerson } from "@plaza/contracts";
import { AvatarSwatch } from "./avatar-swatch";
import { ModerateMenu } from "./moderation";

const zoneName = (id: LobbyPerson["zone"]) => ZONES.find((zone) => zone.id === id)?.name ?? "In the hall";

function statusOf(person: LobbyPerson): string | null {
  if (person.idle) return "Idle";
  if (person.focus) return person.focus.status === "fokus" ? "Focusing 🍅" : "On a break ☕";
  return null;
}

type Props = { people: LobbyPerson[]; you: string | null; canModerate: boolean };

/** Everyone in the room. Admins get a moderation menu on every row but their own. */
export function PresenceList({ people, you, canModerate }: Props) {
  return (
    <section aria-labelledby="presence-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <h2 id="presence-heading" className="text-16 font-semibold">
        In the room ({people.length})
      </h2>
      {people.length === 0 ? (
        <p className="text-14 text-secondary">Nobody is here yet.</p>
      ) : (
        // Focusable so keyboard users reach and scroll it even when it has no buttons.
        <ul
          tabIndex={0}
          aria-labelledby="presence-heading"
          className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        >
          {people.map((person) => {
            const status = statusOf(person);
            return (
              <li key={person.sub} className="flex items-center gap-3">
                <AvatarSwatch avatar={person.avatar} initials={person.initials} />
                <span className="min-w-0 flex-1 text-14">
                  <span className="block truncate font-medium">
                    {person.name}
                    {person.sub === you && <span className="font-regular text-secondary"> (you)</span>}
                  </span>
                  <span className="block truncate text-12 text-secondary">
                    {zoneName(person.zone)}
                    {status && ` · ${status}`}
                  </span>
                </span>
                {canModerate && person.sub !== you && <ModerateMenu person={person} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
