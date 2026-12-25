import { describe, expect, test } from "vite-plus/test";
import { lobbyOpenFromSearch } from "./lobby-open-param";

describe("lobby ?open=", () => {
  test("reads the three panels links may open", () => {
    expect(lobbyOpenFromSearch("?open=look")).toBe("look");
    expect(lobbyOpenFromSearch("?room=lounge&open=status")).toBe("status");
    expect(lobbyOpenFromSearch("?open=quests")).toBe("quests");
    expect(lobbyOpenFromSearch("open=changelog")).toBe("changelog");
  });

  test("ignores anything else", () => {
    expect(lobbyOpenFromSearch("")).toBeNull();
    expect(lobbyOpenFromSearch("?open=admin")).toBeNull();
    expect(lobbyOpenFromSearch("?app=radio")).toBeNull();
  });
});
