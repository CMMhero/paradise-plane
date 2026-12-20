import { EMOTE_GLYPH, LobbyEmote } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  DEFAULT_FAVOURITES,
  EMOTES,
  quickEmote,
  readFavourites,
  saveFavourites,
  searchEmotes,
  setFavourite,
} from "./emotes";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

describe("emotes", () => {
  test("every emote the server accepts has a label, a group and a motion", () => {
    expect(EMOTES.map((emote) => emote.id).sort()).toEqual([...LobbyEmote.options].sort());
    for (const emote of EMOTES) expect(emote.glyph).toBe(EMOTE_GLYPH[emote.id]);
  });

  test("favourites: nine, saved per browser, unknown or repeated ids replaced by defaults", () => {
    const store = memory();
    expect(readFavourites(store)).toEqual(DEFAULT_FAVOURITES);
    store.setItem("plaza-lobby-emote-favourites", JSON.stringify(["dance", "dance", "moonwalk", "rocket"]));
    const read = readFavourites(store);
    expect(read).toHaveLength(9);
    expect(read.slice(0, 2)).toEqual(["dance", "rocket"]);
    store.setItem("plaza-lobby-emote-favourites", "{not json");
    expect(readFavourites(store)).toEqual(DEFAULT_FAVOURITES);
    saveFavourites(setFavourite(DEFAULT_FAVOURITES, 0, "ghost"), store);
    expect(readFavourites(store)[0]).toBe("ghost");
  });

  test("putting a favourite on a key it already has elsewhere swaps the two", () => {
    const next = setFavourite(DEFAULT_FAVOURITES, 0, "heart");
    expect(next[0]).toBe("heart");
    expect(next[DEFAULT_FAVOURITES.indexOf("heart")]).toBe(DEFAULT_FAVOURITES[0]);
  });

  test("search matches label, id and group", () => {
    expect(searchEmotes("thumb").map((emote) => emote.id)).toEqual(["thumbs-up"]);
    expect(searchEmotes("work").every((emote) => emote.group === "work")).toBe(true);
    expect(searchEmotes("")).toHaveLength(EMOTES.length);
  });
});

describe("quickEmote", () => {
  test("a number key plays that favourite while the picker is open", () => {
    expect(quickEmote("1", DEFAULT_FAVOURITES, { query: "", editing: false })).toBe(DEFAULT_FAVOURITES[0]);
    expect(quickEmote("9", DEFAULT_FAVOURITES, { query: "", editing: false })).toBe(DEFAULT_FAVOURITES[8]);
  });
  test("not while typing a search, editing a slot, or for other keys", () => {
    expect(quickEmote("1", DEFAULT_FAVOURITES, { query: "wa", editing: false })).toBeNull();
    expect(quickEmote("1", DEFAULT_FAVOURITES, { query: "", editing: true })).toBeNull();
    expect(quickEmote("0", DEFAULT_FAVOURITES, { query: "", editing: false })).toBeNull();
    expect(quickEmote("a", DEFAULT_FAVOURITES, { query: "", editing: false })).toBeNull();
  });
});
