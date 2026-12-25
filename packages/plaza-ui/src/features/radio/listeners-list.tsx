import { initialsOf, type RadioPerson } from "@plaza/contracts";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { Section } from "../../components/ui/card";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { OpenProfile } from "../profiles/profile-popup";

const byYouThenName = (listeners: readonly RadioPerson[], you: string | null) =>
  [...listeners].sort((a, b) => Number(b.sub === you) - Number(a.sub === you) || a.name.localeCompare(b.name));

/** Who is tuned in right now, you first, live from the station's snapshots. */
export function ListenersList({ listeners, you }: { listeners: RadioPerson[]; you: string }) {
  return (
    <Section
      title={<span id="listeners-heading">Listening ({listeners.length})</span>}
      aria-labelledby="listeners-heading"
      className="self-start"
    >
      {listeners.length === 0 ? (
        <p className="text-14 text-secondary">Nobody is listening yet.</p>
      ) : (
        <ul
          tabIndex={0}
          aria-labelledby="listeners-heading"
          className="-mx-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          {byYouThenName(listeners, you).map((person) => (
            <li
              key={person.sub}
              className={cn(
                "flex rounded-lg transition-colors hover:bg-layer-2/60",
                person.sub === you && "bg-layer-2/40",
              )}
            >
              <OpenProfile sub={person.sub} name={person.name} className="flex-1 px-2 py-1">
                <Avatar size="sm">
                  {person.avatar_url && <AvatarImage src={person.avatar_url} alt="" />}
                  <AvatarFallback>{initialsOf(person.name)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate text-14 font-medium">
                  {person.name}
                  {person.sub === you && <span className="font-regular text-secondary"> (you)</span>}
                </span>
              </OpenProfile>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/**
 * Who is tuned in, as a row of faces with the names in a tooltip and for screen readers: you
 * first, then the others by name. Used where space is short (the header's mini player, the room
 * list). `total` is the full count when `listeners` is only a few of them.
 */
export function ListenerFaces({
  listeners,
  you,
  total = listeners.length,
  max = 6,
  label = "Listening",
}: {
  listeners: RadioPerson[];
  you: string | null;
  total?: number;
  max?: number;
  label?: string;
}) {
  if (total === 0) return null;
  const shown = byYouThenName(listeners, you).slice(0, max);
  const more = total - shown.length;
  const nameOf = (person: RadioPerson) => (person.sub === you ? `${person.name} (you)` : person.name);
  return (
    <ul className="flex items-center -space-x-1.5" aria-label={`${label}: ${total}`}>
      {shown.map((person) => (
        <Hint key={person.sub} label={nameOf(person)}>
          <li className="flex rounded-full ring-2 ring-(--bg-surface-1)">
            <OpenProfile sub={person.sub} name={person.name} variant="face">
              <Avatar size="sm">
                {person.avatar_url && <AvatarImage src={person.avatar_url} alt="" />}
                <AvatarFallback>{initialsOf(person.name)}</AvatarFallback>
              </Avatar>
              <span className="sr-only">{nameOf(person)}</span>
            </OpenProfile>
          </li>
        </Hint>
      ))}
      {more > 0 && <li className="pl-2.5 text-12 text-secondary tabular-nums">+{more}</li>}
    </ul>
  );
}
