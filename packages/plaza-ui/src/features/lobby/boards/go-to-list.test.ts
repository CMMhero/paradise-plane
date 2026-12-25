import { PLAZA_FEATURES, type PlazaFeature } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { PLAZA_DESTINATIONS } from "../../../data/destinations";
import type { HostDestination, HostLobbyTools } from "../../../host-lobby-tools";
import { hasLobbyTools, lobbyToolSections } from "../../../host-lobby-tools";
import { goToGroups, hostGoTo, searchGoTo, type GoTo } from "./go-to-list";
import { LOBBY_TOOLS } from "./lobby-tools-panel";

const Icon = () => null;
const host: HostDestination[] = [
  { id: "inbox", label: "Inbox", group: "Workspace", href: "/acme/notifications/", panel: "inbox" },
  { id: "chat", label: "Chat", group: "Workspace", href: "/acme/chat/", panel: "messages" },
  { id: "kpi", label: "KPI", group: "Workspace", href: "/acme/kinerja/" },
  {
    id: "wh:pages",
    label: "Pages",
    group: "Warehouse",
    href: "/acme/projects/wh/pages",
    folded: true,
    keywords: ["WHS"],
  },
];

const list = (over: Partial<Parameters<typeof goToGroups>[0]> = {}, off: readonly PlazaFeature[] = []) =>
  goToGroups({
    yours: [{ panel: "look", label: "Your look", icon: Icon }],
    tools: LOBBY_TOOLS,
    plaza: PLAZA_DESTINATIONS.filter((page) => page.features.some((key) => !off.includes(key))),
    plazaIcon: () => Icon,
    plazaHref: (path) => `/acme/plaza${path}`,
    host,
    messages: true,
    pages: true,
    room: "office",
    ...over,
  });
const entries = (groups: ReturnType<typeof list>) => groups.flatMap((group) => group.entries);

describe("the Go to list", () => {
  test("every entry opens something, and ids are unique", () => {
    const all = entries(list());
    expect(new Set(all.map((entry) => entry.id)).size).toBe(all.length);
    const target = (goTo: GoTo) => Object.values(goTo).slice(1).join("");
    for (const entry of all) expect(target(entry.goTo), entry.id).toBeTruthy();
  });

  test("every Plaza page the person has is there, in a panel when the lobby can show it", () => {
    const pages = entries(list()).filter((entry) => entry.id.startsWith("plaza:"));
    expect(pages).toHaveLength(PLAZA_DESTINATIONS.filter((page) => page.area !== "lobby").length);
    expect(pages.find((entry) => entry.id === "plaza:collection.shop")?.goTo).toEqual({
      kind: "path",
      path: "/collection/shop",
    });
    const outside = pages.filter((entry) => entry.goTo.kind === "href");
    // Only the full-screen Standby leaves the lobby.
    for (const entry of outside) expect((entry.goTo as { href: string }).href).toMatch(/plaza\/standby/);
  });

  test("a feature that is off hides its pages", () => {
    const off = entries(list({}, ["games", "sap-lab"]));
    expect(off.some((entry) => entry.id.startsWith("plaza:games"))).toBe(false);
    expect(PLAZA_FEATURES.length).toBeGreaterThan(0);
  });

  test("a host page opens its lobby panel only when that panel is served here", () => {
    const here = { tools: LOBBY_TOOLS, messages: true, pages: false };
    expect(hostGoTo(host[0]!, here)).toEqual({ kind: "tool", tool: "inbox" });
    expect(hostGoTo(host[0]!, { ...here, tools: [] })).toEqual({ kind: "href", href: "/acme/notifications/" });
    expect(hostGoTo(host[1]!, here)).toEqual({ kind: "panel", panel: "messages" });
    expect(hostGoTo(host[1]!, { ...here, messages: false })).toEqual({ kind: "href", href: "/acme/chat/" });
    expect(hostGoTo(host[2]!, here)).toEqual({ kind: "href", href: "/acme/kinerja/" });
    // A host that shows its pages here: they open in the lobby, except what it says it cannot show and other sites.
    const pages = { ...here, pages: true };
    expect(hostGoTo(host[2]!, pages)).toEqual({ kind: "page", href: "/acme/kinerja/" });
    expect(hostGoTo({ ...host[2]!, newTab: true }, pages).kind).toBe("href");
    const app = { ...host[2]!, href: "https://sap.test" };
    expect(hostGoTo(app, pages).kind).toBe("href");
    expect(hostGoTo({ ...app, panel: "screen" }, pages)).toEqual({ kind: "screen", url: "https://sap.test" });
    // The panel is not listed again under the work panels.
    expect(entries(list()).filter((entry) => entry.goTo.kind === "tool" && entry.goTo.tool === "inbox")).toHaveLength(
      1,
    );
  });

  test("folded groups come last and the search opens them", () => {
    const groups = list();
    expect(groups.at(-1)).toMatchObject({ title: "Warehouse", folded: true });
    const found = searchGoTo(groups, "warehouse pages");
    expect(found.map((group) => group.title)).toEqual(["Warehouse"]);
    expect(found[0]!.folded).toBeUndefined();
    expect(searchGoTo(groups, "whs")[0]!.entries[0]!.label).toBe("Pages");
    expect(searchGoTo(groups, "zzzz")).toEqual([]);
    expect(searchGoTo(groups, "  ")).toHaveLength(groups.length);
  });

  test("the room you are in is not a place to go", () => {
    const rooms = entries(list()).flatMap(({ goTo }) => (goTo.kind === "room" ? [goTo.room] : []));
    expect(rooms).not.toContain("office");
    expect(rooms).toContain("lounge");
  });

  test("without a host the list still opens, and it does not count as a work tool", () => {
    expect(lobbyToolSections(null).goto).toBe(true);
    expect(hasLobbyTools(null)).toBe(false);
    expect(hasLobbyTools({ stickies: async () => [] } as unknown as HostLobbyTools)).toBe(false);
  });
});
