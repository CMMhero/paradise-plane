import type { LobbyEmote } from "@plaza/contracts";
import { Pencil, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Hint } from "../../components/ui/tooltip";
import { EMOTE_GROUPS, emoteInfo, quickEmote, searchEmotes, setFavourite, type EmoteGroup } from "./emotes";

type Tab = "favourites" | EmoteGroup;

type Props = {
  favourites: readonly LobbyEmote[];
  disabled: boolean;
  /** A keyboard is at hand: show the search box and the number keys. */
  keyboard: boolean;
  onPlay: (emote: LobbyEmote) => void;
  onFavourites: (next: LobbyEmote[]) => void;
  onClose: () => void;
};

/**
 * Every emote, in tabs by group with your nine favourites first (keys 1 to 9). "Edit keys"
 * picks a slot, then an emote to put on it. Searchable when there is a keyboard; the number keys 1 to 9 play a favourite straight away.
 */
export function EmotePicker({ favourites, disabled, keyboard, onPlay, onFavourites, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("favourites");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (keyboard) search.current?.focus({ preventScroll: true });
  }, [keyboard]);

  const shown = query.trim()
    ? searchEmotes(query)
    : tab === "favourites"
      ? favourites.map(emoteInfo)
      : searchEmotes("").filter((emote) => emote.group === tab);

  const pick = (emote: LobbyEmote) => {
    if (editing !== null) {
      onFavourites(setFavourite(favourites, editing, emote));
      setEditing(null);
      setTab("favourites");
      return;
    }
    onPlay(emote);
  };

  return (
    <div
      role="dialog"
      aria-label="Emote picker"
      className="flex min-h-0 w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-2xl bg-surface-1 p-2 shadow-overlay-200 *:shrink-0"
      onKeyDown={(event) => {
        // 1 to 9 play that favourite at once, even with the search box focused, until you type a query.
        const quick =
          disabled || event.ctrlKey || event.altKey || event.metaKey
            ? null
            : quickEmote(event.key, favourites, { query, editing: editing !== null });
        if (quick) {
          event.preventDefault();
          event.stopPropagation();
          onPlay(quick);
          return;
        }
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {keyboard && (
        <Label className="h-10 rounded-lg bg-layer-1 px-3 font-regular">
          <Search className="size-4 text-tertiary" aria-hidden />
          <span className="sr-only">Search emotes</span>
          <Input
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search emotes, or press 1–9"
            className="h-full flex-1 rounded-none border-0 bg-transparent px-0 text-14 focus-visible:ring-0 sm:h-full"
          />
        </Label>
      )}
      {!query.trim() && (
        <Tabs value={tab} onValueChange={(next) => setTab(next as Tab)} className="gap-0">
          <TabsList aria-label="Emote groups" className="w-full gap-1 rounded-none bg-transparent p-0">
            {(["favourites", ...EMOTE_GROUPS.map((group) => group.id)] as Tab[]).map((id) => (
              <TabsTrigger
                key={id}
                value={id}
                className="h-9 flex-none rounded-full bg-layer-1 px-3 text-12 hover:bg-layer-2 hover:text-secondary data-[state=active]:bg-accent-primary data-[state=active]:text-on-color data-[state=active]:shadow-none data-[state=active]:hover:bg-accent-primary data-[state=active]:hover:text-on-color"
              >
                {id === "favourites" ? "★ Keys" : EMOTE_GROUPS.find((group) => group.id === id)!.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {editing !== null && (
        <p className="px-1 text-12 text-secondary" role="status">
          Pick an emote for key {editing + 1}.
        </p>
      )}
      <ul className="grid min-h-0 shrink! grid-cols-5 gap-1 overflow-y-auto" aria-label="Emotes">
        {shown.map((emote, index) => {
          const slot = favourites.indexOf(emote.id);
          return (
            <li key={emote.id}>
              <Hint label={slot >= 0 && keyboard ? `${emote.label} (${slot + 1})` : emote.label}>
                <Button
                  variant={tab === "favourites" && editing === index ? "secondary" : "ghost"}
                  className="relative h-12 w-full flex-col gap-0 rounded-xl p-0 text-24"
                  disabled={disabled && editing === null}
                  aria-label={slot >= 0 && keyboard ? `${emote.label} (${slot + 1})` : emote.label}
                  onClick={() =>
                    tab === "favourites" && editing !== null && !query.trim() ? setEditing(index) : pick(emote.id)
                  }
                >
                  <span aria-hidden>{emote.glyph}</span>
                  {keyboard && slot >= 0 && (
                    <span aria-hidden className="absolute top-0.5 right-1 text-[10px] leading-none text-tertiary">
                      {slot + 1}
                    </span>
                  )}
                </Button>
              </Hint>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="px-1 py-2 text-12 text-secondary">No emote matches.</p>}
      {tab === "favourites" && !query.trim() && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9 self-start"
          aria-pressed={editing !== null}
          onClick={() => setEditing(editing === null ? 0 : null)}
        >
          <Pencil aria-hidden />
          {editing === null ? "Edit keys" : "Done"}
        </Button>
      )}
    </div>
  );
}
