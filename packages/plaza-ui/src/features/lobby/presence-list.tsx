import { isAway, LOBBY_ROOMS, type LobbyOnline, type LobbyRoomId } from "@plaza/contracts";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { AvatarSwatch } from "./avatar-swatch";
import { ModerateMenu } from "./moderation";
import { PersonActions } from "./person-actions";

function statusOf(person: LobbyOnline): string {
  if (isAway(person)) return "Away";
  if (person.focus) return person.focus.status === "fokus" ? "Focusing 🍅" : "On a break ☕";
  return person.seated ? "Sitting" : "Walking around";
}

type Props = {
  online: LobbyOnline[];
  you: string | null;
  room: LobbyRoomId;
  /** People from your division are listed first. */
  division: string | null;
  canModerate: boolean;
  onGo: (room: LobbyRoomId) => void;
};

/**
 * Who is online in every room, from the directory, each with a green (online) or amber (away) dot.
 * Your room first, then the others, each with a button to go there, and the same View profile and Message actions as tapping their character.
 * Admins get a moderation menu on every row but their own.
 */
export function PresenceList({ online, you, room, division, canModerate, onGo }: Props) {
  const rank = (person: LobbyOnline) =>
    (person.room === room ? 0 : 2) + (division && person.badge?.code === division ? 0 : 1);
  const people = [...online].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const here = online.filter((person) => person.room === room).length;

  return (
    <section aria-labelledby="presence-heading" className="flex flex-col gap-3">
      <h2 id="presence-heading" className="text-12 font-medium text-secondary">
        {online.length} online · {here} here
      </h2>
      {people.length === 0 ? (
        <p className="text-14 text-secondary">Nobody is here yet.</p>
      ) : (
        // Focusable so keyboard users reach and scroll it even when it has no buttons.
        <ul
          tabIndex={0}
          aria-labelledby="presence-heading"
          className="flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        >
          {people.map((person) => {
            const where = LOBBY_ROOMS.find((candidate) => candidate.id === person.room)!;
            return (
              <li key={`${person.room}:${person.sub}`} className="flex min-h-10 items-center gap-3">
                <span className="relative shrink-0">
                  <AvatarSwatch avatar={person.avatar} initials={person.initials} photo={person.photo} />
                  <Hint label={isAway(person) ? "Away" : "Online"}>
                    <span
                      role="img"
                      aria-label={isAway(person) ? "Away" : "Online"}
                      className={cn(
                        "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-surface-1",
                        isAway(person) ? "bg-warning-primary" : "bg-success-primary",
                      )}
                    />
                  </Hint>
                </span>
                <span className="min-w-0 flex-1 text-14">
                  <span className="block truncate font-medium">
                    {person.badge && (
                      <Hint label={person.badge.code}>
                        <span>{person.badge.emoji || person.badge.code} </span>
                      </Hint>
                    )}
                    {person.name}
                    {person.sub === you && <span className="font-regular text-secondary"> (you)</span>}
                  </span>
                  <span className="block truncate text-12 text-secondary">
                    {where.emoji} {where.name} · {statusOf(person)}
                  </span>
                </span>
                {person.room !== room && person.sub !== you && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Go to ${where.name}`}
                    onClick={() => onGo(person.room)}
                  >
                    Go
                  </Button>
                )}
                {person.sub !== you && <PersonActions sub={person.sub} name={person.name} variant="row" />}
                {canModerate && person.sub !== you && <ModerateMenu person={person} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
