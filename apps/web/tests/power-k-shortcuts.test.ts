import { describe, expect, it, vi } from "vite-plus/test";
import { withoutTypingShortcuts } from "@/components/power-k/core/registry";
import type { IPowerKCommandRegistry } from "@/components/power-k/core/registry";
import { ShortcutHandler } from "@/components/power-k/core/shortcut-handler";
import type { TPowerKCommandConfig, TPowerKContext } from "@/components/power-k/core/types";

const command = (keys: Partial<TPowerKCommandConfig>) =>
  ({ id: "x", type: "action", ...keys }) as unknown as TPowerKCommandConfig;

describe("typing never triggers a command", () => {
  it("drops letters, sequences and shift + letter", () => {
    for (const keys of [{ keySequence: "ni" }, { shortcut: "s" }, { modifierShortcut: "shift+e" }]) {
      const kept = withoutTypingShortcuts(command(keys));
      expect([kept.shortcut, kept.keySequence, kept.modifierShortcut]).toEqual([undefined, undefined, undefined]);
    }
  });

  it("keeps Cmd/Ctrl combinations", () => {
    expect(withoutTypingShortcuts(command({ modifierShortcut: "cmd+shift+," })).modifierShortcut).toBe("cmd+shift+,");
  });

  it("ignores plain letters and Shift, runs Ctrl + B and opens the palette with Ctrl + K", () => {
    const action = vi.fn();
    const open = vi.fn();
    const found = command({ action } as Partial<TPowerKCommandConfig>);
    const findByModifierShortcut = vi.fn(() => found);
    const handler = new ShortcutHandler(
      { findByModifierShortcut } as unknown as IPowerKCommandRegistry,
      () => ({}) as TPowerKContext,
      open
    );
    const press = (key: string, held: Partial<KeyboardEvent> = {}) =>
      handler.handleKeyDown({ key, target: null, preventDefault: vi.fn(), ...held } as unknown as KeyboardEvent);
    press("n");
    press("i");
    press("E", { shiftKey: true });
    expect(findByModifierShortcut).not.toHaveBeenCalled();
    press("b", { ctrlKey: true });
    expect(action).toHaveBeenCalledTimes(1);
    press("k", { ctrlKey: true });
    expect(open).toHaveBeenCalledTimes(1);
  });
});
