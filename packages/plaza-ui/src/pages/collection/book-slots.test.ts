import { describe, expect, test } from "vite-plus/test";
import { ballValve, elbow, gateValve } from "../../components/cards/fixtures";
import type { OwnedCard } from "../../lib/cards-api";
import { bookSlots, finishesOf, paginate } from "./book-slots";

const owned = (card_id: string, finish: OwnedCard["finish"], count = 1, serials: number[] = []): OwnedCard => ({
  card_id,
  finish,
  count,
  first_at: "2026-12-01T00:00:00Z",
  serials,
  editions: [],
});

describe("book slots", () => {
  test("a mythic is rainbow only; every other card rolls four finishes", () => {
    expect(finishesOf(ballValve)).toEqual(["rainbow"]);
    expect(finishesOf(elbow)).toEqual(["standard", "foil", "holo", "special"]);
  });

  test("each owned finish of a card is its own slot, in finish order", () => {
    const slots = bookSlots(
      [gateValve],
      [owned(gateValve.id, "special", 1, [7]), owned(gateValve.id, "standard", 3), owned(gateValve.id, "holo")],
    );
    expect(slots.map((slot) => [slot.finish, slot.owned?.count ?? null])).toEqual([
      ["standard", 3],
      ["holo", 1],
      ["special", 1],
    ]);
  });

  test("a missing card keeps one empty pocket for its base finish", () => {
    const slots = bookSlots([elbow, ballValve], []);
    expect(slots.map((slot) => [slot.card.id, slot.finish, slot.owned])).toEqual([
      [elbow.id, "standard", null],
      [ballValve.id, "rainbow", null],
    ]);
  });

  test("owning only a foil still leaves an empty standard pocket", () => {
    const slots = bookSlots([elbow], [owned(elbow.id, "foil")]);
    expect(slots.map((slot) => [slot.finish, slot.owned !== null])).toEqual([
      ["standard", false],
      ["foil", true],
    ]);
  });

  test("showing every finish adds an empty pocket for each one still missing", () => {
    const slots = bookSlots([elbow, ballValve], [owned(elbow.id, "holo")], { allFinishes: true });
    expect(slots.map((slot) => `${slot.card.id}:${slot.finish}:${slot.owned ? "own" : "empty"}`)).toEqual([
      `${elbow.id}:standard:empty`,
      `${elbow.id}:foil:empty`,
      `${elbow.id}:holo:own`,
      `${elbow.id}:special:empty`,
      `${ballValve.id}:rainbow:empty`,
    ]);
  });

  test("pages hold nine pockets, and an empty book still has one page", () => {
    expect(paginate(Array.from({ length: 20 }, (_, i) => i)).map((page) => page.length)).toEqual([9, 9, 2]);
    expect(paginate([])).toEqual([[]]);
  });
});
