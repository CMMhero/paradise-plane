import type { VisitState } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { newLobbyCoins, VISIT_CHECK_MS, visitDue } from "./coin-toaster";
import { nextVisitText, VisitDots } from "./visit-dots";

const visit = (over: Partial<VisitState> = {}): VisitState => ({
  day: "2026-12-28",
  visited: true,
  stamp: 1,
  coins: 1,
  lobby_minutes: 0,
  lobby_coins: 0,
  ...over,
});

describe("when the browser asks", () => {
  const at = Date.parse("2026-12-28T16:58:00Z");
  test("on the first use, on a new Jakarta day, and otherwise every five minutes", () => {
    expect(visitDue(null, at)).toBe(true);
    const asked = { day: "2026-12-28", at };
    expect(visitDue(asked, at + 60_000)).toBe(false);
    // Midnight in Jakarta is 17:00 UTC.
    expect(visitDue(asked, at + 2 * 60_000)).toBe(true);
    const noon = Date.parse("2026-12-28T05:00:00Z");
    expect(visitDue({ day: "2026-12-28", at: noon }, noon + VISIT_CHECK_MS)).toBe(true);
  });

  test("lobby coins are announced once, and never from another day or the first look", () => {
    expect(newLobbyCoins(null, visit({ lobby_coins: 2 }))).toBe(0);
    expect(newLobbyCoins(visit(), visit({ lobby_coins: 1 }))).toBe(1);
    expect(newLobbyCoins(visit({ lobby_coins: 1 }), visit({ lobby_coins: 1 }))).toBe(0);
    expect(newLobbyCoins(visit({ day: "2026-12-27" }), visit({ lobby_coins: 1 }))).toBe(0);
  });
});

test("the visit card names the next paying day and fills the stamps", () => {
  expect(nextVisitText({ stamp: 1 })).toBe("1 coin in 3 more visit days");
  expect(nextVisitText({ stamp: 6 })).toBe("Next visit day: 2 coins");
  const html = renderToStaticMarkup(<VisitDots visit={{ stamp: 4 }} />);
  expect(html).toContain("Visit 4 of 7");
  expect(html.match(/data-done/g)).toHaveLength(4);
});
