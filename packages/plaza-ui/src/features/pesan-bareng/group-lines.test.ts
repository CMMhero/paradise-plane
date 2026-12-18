import type { OrderLine, OrderParticipant } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { groupLines } from "./group-lines";

const person = (sub: string): OrderParticipant => ({
  sub,
  name: sub,
  joined_at: "2026-12-19T02:00:00.000Z",
  subtotal: 0,
  fee_share: null,
  total: null,
  payment: null,
  paid_at: null,
  confirmed_at: null,
});
const line = (id: string, sub: string): OrderLine => ({
  id,
  sub,
  item_name: id,
  qty: 1,
  unit_price: 1000,
  note: null,
  line_total: 1000,
});

describe("groupLines", () => {
  const order = {
    participants: [person("a"), person("b"), person("c")],
    lines: [line("x", "b"), line("y", "a"), line("z", "b"), line("orphan", "gone")],
  };
  test("groups lines per participant and puts me first", () => {
    const grouped = groupLines(order, "b");
    expect(grouped.map((g) => g.participant.sub)).toEqual(["b", "a", "c"]);
    expect(grouped[0]!.lines.map((l) => l.id)).toEqual(["x", "z"]);
    expect(grouped[2]!.lines).toEqual([]);
  });
  test("keeps join order when I have not joined", () => {
    expect(groupLines(order, undefined).map((g) => g.participant.sub)).toEqual(["a", "b", "c"]);
  });
  test("drops lines of people who are not participants", () => {
    expect(groupLines(order, "a").flatMap((g) => g.lines.map((l) => l.id))).not.toContain("orphan");
  });
});
