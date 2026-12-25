import { isAway, LOBBY_ROOMS, type LobbyOnline, type LobbyRoomId } from "@plaza/contracts";

/**
 * One entry per person. The directory can briefly list someone twice: a ghost session in the room
 * they left, until the server's `moved` eviction or the heartbeat sweep catches up. You are where
 * your own view says you are; for anyone else an entry that is not away wins, since the ghost is
 * the socket nobody is using. Otherwise the first entry stays. Order is otherwise kept.
 */
export function dedupeOnline(online: readonly LobbyOnline[], you: string | null, room: LobbyRoomId): LobbyOnline[] {
  const score = (person: LobbyOnline) =>
    (person.sub === you && person.room === room ? 2 : 0) + (isAway(person) ? 0 : 1);
  const best = new Map<string, LobbyOnline>();
  for (const person of online) {
    const kept = best.get(person.sub);
    if (!kept || score(person) > score(kept)) best.set(person.sub, person);
  }
  return online.filter((person) => best.get(person.sub) === person);
}

export type PeopleSectionId = "here" | "elsewhere" | "away";

export type PeopleSection = { id: PeopleSectionId; label: string; people: LobbyOnline[] };

export const SECTION_LABEL: Record<PeopleSectionId, string> = {
  here: "In this room",
  elsewhere: "Elsewhere",
  away: "Away",
};

/**
 * The People list's sections, in order: you and whoever else is online in your room, the online
 * people in other rooms, then everyone away. Your division first inside each, then by name.
 * Empty sections are left out. `query` keeps the people whose name, division or room matches.
 */
export function peopleSections(
  online: readonly LobbyOnline[],
  {
    you,
    room,
    division,
    query = "",
  }: { you: string | null; room: LobbyRoomId; division: string | null; query?: string },
): PeopleSection[] {
  const needle = query.trim().toLocaleLowerCase();
  const matches = (person: LobbyOnline) =>
    !needle ||
    [person.name, person.badge?.code ?? "", person.moment ? "" : roomName(person.room)].some((text) =>
      text.toLocaleLowerCase().includes(needle),
    );
  const sectionOf = (person: LobbyOnline): PeopleSectionId =>
    person.sub === you ? "here" : isAway(person) ? "away" : person.room === room ? "here" : "elsewhere";
  const rank = (person: LobbyOnline) =>
    (person.sub === you ? 0 : 2) + (division && person.badge?.code === division ? 0 : 1);
  const sorted = [...online].filter(matches).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return (["here", "elsewhere", "away"] as const)
    .map((id) => ({ id, label: SECTION_LABEL[id], people: sorted.filter((person) => sectionOf(person) === id) }))
    .filter((section) => section.people.length > 0);
}

export const roomName = (id: LobbyRoomId) => LOBBY_ROOMS.find((candidate) => candidate.id === id)?.name ?? id;
