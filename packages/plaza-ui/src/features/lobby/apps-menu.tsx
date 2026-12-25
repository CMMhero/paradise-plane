import {
  Backpack,
  BookMarked,
  Clapperboard,
  Footprints,
  Keyboard,
  LayoutGrid,
  PackageOpen,
  Settings,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useState } from "react";
import { BarButton } from "./action-bar";
import type { LobbyApp, LobbyAppId } from "./apps";
import { NewChip } from "./boards/changelog-panel";
import { InboxBadge } from "./boards/inbox-panel";
import type { LobbyTool, ToolSection } from "./boards/lobby-tools-panel";
import { keyed, LobbyMenu, type MenuItem, type MenuSection } from "./lobby-menu";
import { shortcut, type ShortcutId } from "./shortcuts";

/** How many of the last opened ones lead the menu: one strip. */
export const RECENT_MAX = 4;
const keyOf = (sub: string) => `plaza-lobby:${sub}:recent-apps`;

export function readRecentApps(sub: string | null): string[] {
  try {
    const raw: unknown = JSON.parse((sub && window.localStorage.getItem(keyOf(sub))) || "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** `id` first, the others after it, no repeats. */
export const withRecent = (list: readonly string[], id: string): string[] =>
  [id, ...list.filter((other) => other !== id)].slice(0, RECENT_MAX);

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whose recent ones to keep. */
  sub: string | null;
  hints: boolean;
  /** One of its panels is open. */
  active: boolean;
  apps: readonly LobbyApp[];
  tools: readonly LobbyTool[];
  hasCollection: boolean;
  inboxUnread: number;
  /** A release this person has not read about. */
  changelogNew: boolean;
  onApp: (app: LobbyAppId) => void;
  onTool: (tool: ToolSection) => void;
  onCollection: (packs: boolean) => void;
  onShowcase: () => void;
  onInventory: () => void;
  onSettings: () => void;
  onQuests: () => void;
  onTour: () => void;
  onCinema: () => void;
  onHelp: () => void;
};

/** Everything the lobby opens in its side panel, on the bar's Apps button: the last opened first, then by whose it is. */
export function AppsMenu(props: Props) {
  const { hints, sub, onOpenChange } = props;
  const [recent, setRecent] = useState<string[]>(() => readRecentApps(sub));
  const pick = (id: string, open: () => void) => () => {
    const next = withRecent(recent, id);
    setRecent(next);
    try {
      if (sub) window.localStorage.setItem(keyOf(sub), JSON.stringify(next));
    } catch {
      // Only a convenience.
    }
    onOpenChange(false);
    open();
  };
  const keys = (id: ShortcutId) => (hints ? shortcut(id).label : null);

  const yours: MenuItem[] = [
    {
      id: "showcase",
      label: "Showcase",
      icon: <Sparkles />,
      keys: keys("showcase"),
      onPick: pick("showcase", props.onShowcase),
    },
    {
      id: "inventory",
      label: "Inventory",
      icon: <Backpack />,
      keys: keys("inventory"),
      onPick: pick("inventory", props.onInventory),
    },
    ...(props.hasCollection
      ? [
          {
            id: "collection",
            label: "Collection",
            icon: <BookMarked />,
            keys: keys("collection"),
            onPick: pick("collection", () => props.onCollection(false)),
          },
          {
            id: "packs",
            label: "Open packs",
            icon: <PackageOpen />,
            keys: keys("packs"),
            onPick: pick("packs", () => props.onCollection(true)),
          },
        ]
      : []),
    {
      id: "cinema",
      label: "Cinematic mode",
      icon: <Clapperboard />,
      keys: keys("cinema"),
      onPick: pick("cinema", props.onCinema),
    },
    { id: "quests", label: "Quests", icon: <Trophy />, onPick: pick("quests", props.onQuests) },
    { id: "tour", label: "Pipo's tour", icon: <Footprints />, onPick: pick("tour", props.onTour) },
    { id: "settings", label: "Settings", icon: <Settings />, onPick: pick("settings", props.onSettings) },
  ];
  const plaza = props.apps
    // The Collection has its own rows above.
    .filter((app) => app.id !== "collection")
    .map((app): MenuItem => {
      const id = `app:${app.id}`;
      return { id, label: app.label, icon: <app.icon />, onPick: pick(id, () => props.onApp(app.id)) };
    });
  const work = props.tools.map((tool): MenuItem => {
    const id = `tool:${tool.id}`;
    return {
      id,
      label: tool.label,
      icon: <tool.icon />,
      end:
        tool.id === "inbox" ? (
          <InboxBadge count={props.inboxUnread} />
        ) : tool.id === "changelog" && props.changelogNew ? (
          <NewChip />
        ) : undefined,
      onPick: pick(id, () => props.onTool(tool.id)),
    };
  });
  const all = [...yours, ...plaza, ...work];
  const again = recent.flatMap((id) => all.find((item) => item.id === id) ?? []);
  const sections: MenuSection[] = [
    { id: "recent", title: "Recent", items: again, as: "tiles", repeat: true },
    { id: "yours", title: "Yours", items: yours, as: "columns" },
    { id: "work", title: "Work", items: work, as: "columns" },
    { id: "plaza", title: "Plaza", items: plaza, as: "columns" },
    ...(hints
      ? [
          {
            id: "help",
            title: "Help",
            as: "columns" as const,
            items: [
              {
                id: "help",
                label: "Keyboard shortcuts",
                icon: <Keyboard />,
                keys: keys("help"),
                onPick: () => {
                  onOpenChange(false);
                  props.onHelp();
                },
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <LobbyMenu
      open={props.open}
      onOpenChange={onOpenChange}
      hint={keyed("Apps", keys("apps"))}
      label="Apps"
      search="Search apps"
      keyboard={hints}
      sections={sections}
      side="top"
      align="center"
      className="w-[min(28rem,calc(100vw-1rem))]"
    >
      <BarButton
        label="Apps"
        icon={LayoutGrid}
        keyId="apps"
        hints={hints}
        tip={false}
        active={props.open || props.active}
        badge={props.inboxUnread}
      />
    </LobbyMenu>
  );
}
