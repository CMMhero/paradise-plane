import type { AccessBind } from "@plaza/contracts";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * What the ways into Plaza's pages do (contracts lobby-access.ts): each opens its page in the
 * lobby's side panel, never a page change; the "Go to" screens open the directory (go-to-panel.tsx).
 */
export const ACCESS_PATHS: Readonly<Record<Exclude<AccessBind, "gokiosk">, { verb: string; path: string }>> = {
  cashier: { verb: "Open the shop", path: "/collection/shop" },
  staffwall: { verb: "Open your profile", path: "/profile" },
  levelchart: { verb: "See your XP and level", path: "/arena?tab=xp" },
  saplab: { verb: "Open SAP Lab", path: "/games?tab=sap-lab" },
  seasonposter: { verb: "Open Wrapped", path: "/wrapped" },
  trophyshelf: { verb: "See your awards", path: "/collection?tab=awards" },
  displaytablet: { verb: "Set up a display", path: "/display" },
};

export function accessHandlers(): Record<string, ObjectHandler> {
  const pages = Object.entries(ACCESS_PATHS).map(([bind, { verb, path }]): [string, ObjectHandler] => [
    `prop:${bind}`,
    { verb: () => verb, run: ({ openPath }) => openPath(path) },
  ]);
  return {
    ...Object.fromEntries(pages),
    "prop:gokiosk": { verb: () => "Go to a page", run: ({ openTool }) => openTool("goto") },
  };
}

/** Plugs the handlers in through `register` (no import of the registry at run time, so no cycle). */
export function registerAccessHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(accessHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
