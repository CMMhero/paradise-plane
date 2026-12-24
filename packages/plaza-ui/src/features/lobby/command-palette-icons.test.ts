import { LOBBY_COMMAND_NAMES } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { COMMANDS } from "./chat-commands";
import { COMMAND_ICON } from "./command-palette";

describe("command palette icons", () => {
  test("every command the contracts name has an icon (a missing one crashes the palette)", () => {
    for (const name of LOBBY_COMMAND_NAMES) expect(COMMAND_ICON[name], name).toBeTruthy();
  });

  test("every listed command is a contract command", () => {
    for (const spec of COMMANDS) expect(LOBBY_COMMAND_NAMES, spec.name).toContain(spec.name);
  });
});
