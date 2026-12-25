import { isAway, LOBBY_ROOMS, type LobbyOnline, type LobbyRoomId, PRIVATE_LINE } from "@plaza/contracts";
import { ChevronDown, DoorOpen, Search } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { PersonAvatar, StatusDot } from "../../components/person-avatar";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { cn } from "../../lib/utils";
import { ModerateMenu } from "./moderation";
import { ACTION_BUTTON, PersonActions } from "./person-actions";
import { dedupeOnline, peopleSections } from "./presence-order";

/** More people than this and the list gets a search box. */
export const SEARCH_FROM = 8;

function statusOf(person: LobbyOnline): string {
  if (person.moment) return PRIVATE_LINE;
  if (isAway(person)) return "Away";
  if (person.focus) return person.focus.status === "fokus" ? "Focusing 🍅" : "On a break ☕";
  return person.seated ? "Sitting" : "Walking around";
}

type Props = {
  online: LobbyOnline[];
  you: string | null;
  room: LobbyRoomId;
  /** People from your division are listed first in each section. */
  division: string | null;
  canModerate: boolean;
  onGo: (room: LobbyRoomId) => void;
};

/**
 * Who is online in every room, one row per person (duplicates from a ghost session are merged):
 * the name first on its own line, then one quiet line with their division, room and what they are
 * doing, and a green (online) or amber (away) dot on the avatar. Sections: in this room (you
 * first), elsewhere, away. A search box shows past `SEARCH_FROM` people.
 *
 * Rows carry no buttons. Pressing one (click, Enter, Space) expands it in place (`aria-expanded`)
 * with Go to their room, Message, View profile and, for admins, Moderate. Up and Down move between
 * rows (one tab stop for the whole list), Home and End jump, Escape collapses the open row before
 * the lobby's own Escape closes the panel.
 */
export function PresenceList({ online, you, room, division, canModerate, onGo }: Props) {
  const people = dedupeOnline(online, you, room);
  const here = people.filter((person) => person.room === room && !person.moment).length;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchable = people.length > SEARCH_FROM;
  const sections = peopleSections(people, { you, room, division, query: searchable ? query : "" });
  const shown = sections.flatMap((section) => section.people);
  // The roving tab stop: the last row focused, or the first when that one is gone.
  const stop = shown.some((person) => person.sub === active) ? active : (shown[0]?.sub ?? null);
  const ids = useId();

  const rows = () => [...(listRef.current?.querySelectorAll<HTMLElement>("[data-person-row]") ?? [])];
  const focusRow = (index: number) => {
    const all = rows();
    all[Math.max(0, Math.min(all.length - 1, index))]?.focus();
  };

  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    // A Radix menu or dialog (Moderate) already used it, or the key came from its portal.
    if (event.defaultPrevented || !listRef.current?.contains(event.target as Node)) return;
    const row = (event.target as Element).closest("li")?.querySelector<HTMLElement>("[data-person-row]");
    const index = row ? rows().indexOf(row) : -1;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusRow(index + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      focusRow(event.key === "Home" ? 0 : rows().length - 1);
    } else if (event.key === "Escape" && open !== null && row?.dataset.sub === open) {
      // Collapse first; the next Escape reaches lobby-layers and closes the panel.
      event.preventDefault();
      setOpen(null);
      row.focus();
    }
  };

  return (
    <section aria-labelledby="presence-heading" className="flex flex-col gap-3">
      <h2 id="presence-heading" className="text-12 font-medium text-secondary">
        {people.length} online · {here} here
      </h2>
      {searchable && (
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tertiary"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                focusRow(0);
              } else if (event.key === "Escape" && query) {
                // Clear first; with nothing typed, Escape leaves the field as usual (lobby-layers).
                event.preventDefault();
                setQuery("");
              }
            }}
            placeholder="Search people"
            aria-label="Search people"
            className="h-11 pl-9 sm:h-11"
          />
        </div>
      )}
      {people.length === 0 ? (
        <p className="text-14 text-secondary">Nobody is here yet.</p>
      ) : shown.length === 0 ? (
        <p className="text-14 text-secondary">Nobody matches “{query.trim()}”.</p>
      ) : (
        <div ref={listRef} className="flex flex-col gap-3" onKeyDown={onListKey}>
          {sections.map((section) => (
            <div key={section.id} className="flex flex-col gap-1">
              <h3 id={`${ids}-${section.id}`} className="px-2 text-12 font-medium text-tertiary">
                {section.label} · {section.people.length}
              </h3>
              <ul aria-labelledby={`${ids}-${section.id}`} className="flex flex-col gap-0.5">
                {section.people.map((person) => (
                  <PersonRow
                    key={person.sub}
                    person={person}
                    you={person.sub === you}
                    elsewhere={person.room !== room || person.moment === true}
                    expanded={open === person.sub}
                    tabStop={stop === person.sub}
                    actionsId={`${ids}-actions-${person.sub}`}
                    canModerate={canModerate}
                    onToggle={() => setOpen((current) => (current === person.sub ? null : person.sub))}
                    onFocus={() => setActive(person.sub)}
                    onGo={onGo}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type RowProps = {
  person: LobbyOnline;
  you: boolean;
  elsewhere: boolean;
  expanded: boolean;
  tabStop: boolean;
  actionsId: string;
  canModerate: boolean;
  onToggle: () => void;
  onFocus: () => void;
  onGo: (room: LobbyRoomId) => void;
};

function PersonRow({
  person,
  you,
  elsewhere,
  expanded,
  tabStop,
  actionsId,
  canModerate,
  onToggle,
  onFocus,
  onGo,
}: RowProps) {
  const where = LOBBY_ROOMS.find((candidate) => candidate.id === person.room)!;
  const away = isAway(person);
  const badge = person.badge;

  return (
    <li className={cn("rounded-lg", expanded && "bg-layer-2")}>
      <Button
        variant="ghost"
        data-person-row
        data-sub={person.sub}
        tabIndex={tabStop ? 0 : -1}
        aria-expanded={expanded}
        aria-controls={expanded ? actionsId : undefined}
        onClick={onToggle}
        onFocus={onFocus}
        className="h-auto min-h-11 w-full justify-start gap-3 px-2 py-1.5 text-left font-regular whitespace-normal hover:bg-layer-transparent-hover aria-expanded:bg-transparent active:not-aria-[haspopup]:translate-y-0 max-sm:h-auto"
      >
        <PersonAvatar
          name={person.name}
          url={person.picture ?? person.photo}
          look={person.avatar}
          sub={person.sub}
          dot={<StatusDot status={away ? "away" : "online"} />}
        />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-1 text-14">
            <span data-person-name className="min-w-0 truncate font-medium">
              {person.name}
            </span>
            {you && <span className="shrink-0 text-secondary">(you)</span>}
          </span>
          <span className="block truncate text-12 text-secondary">
            {badge && (
              <span>
                {badge.emoji ? (
                  <>
                    <span aria-hidden className="text-12">
                      {badge.emoji}
                    </span>
                    <span className="sr-only">{badge.code}</span>
                  </>
                ) : (
                  badge.code
                )}{" "}
              </span>
            )}
            {person.moment ? "" : `${where.name} · `}
            {statusOf(person)}
          </span>
          {person.note && <span className="block truncate text-12 text-tertiary italic">“{person.note}”</span>}
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 text-tertiary transition-transform", expanded && "rotate-180")}
        />
      </Button>
      {expanded && (
        <div
          id={actionsId}
          role="group"
          aria-label={`Actions for ${person.name}`}
          className="flex flex-wrap gap-1.5 px-2 pt-1 pb-2"
        >
          {elsewhere && !you && !person.moment && (
            <Button variant="outline" className={ACTION_BUTTON} onClick={() => onGo(person.room)}>
              <DoorOpen aria-hidden />
              <span>Go to {where.name}</span>
            </Button>
          )}
          <PersonActions sub={person.sub} name={person.name} variant="row" self={you} />
          {canModerate && !you && <ModerateMenu person={person} />}
        </div>
      )}
    </li>
  );
}
