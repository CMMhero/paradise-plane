import { HomeBoard, isHostWidget, WIDGETS, widgetOn, type WidgetKey } from "@plaza/contracts";
import { Pin, PinOff } from "lucide-react";
import { useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { Button } from "../components/ui/button";
import { Hint } from "../components/ui/tooltip";
import { useFeatures } from "../hooks/use-features";
import { useHostWidgets } from "../host-widgets";
import { usePlazaLocation } from "../plaza-context";
import { isPinned, saveHome, togglePin, useHome, useHomeWrite } from "./home-api";

/**
 * Which widget each Plaza page pins. A page with tabs lists its tabs in their order; the first
 * one that is on stands for the page when the URL names no tab, as `TabbedPage` does.
 */
export const PAGE_WIDGETS: readonly { path: string; tab?: string; widget: WidgetKey }[] = [
  { path: "/arena", tab: "xp", widget: "xp" },
  { path: "/arena", tab: "leaderboard", widget: "leaderboard" },
  { path: "/collection", tab: "cards", widget: "daily_pack" },
  { path: "/collection", tab: "awards", widget: "badges" },
  { path: "/games", tab: "daily", widget: "games" },
  { path: "/games", tab: "sap-lab", widget: "sap" },
  { path: "/games/kata-pipa", widget: "games" },
  { path: "/games/sambung-pipa", widget: "games" },
  { path: "/games/group-up", widget: "games" },
  { path: "/games/spec-match", widget: "games" },
  { path: "/games/fitting-fit", widget: "games" },
  { path: "/games/rack-run", widget: "games" },
  { path: "/games/whats-that-part", widget: "games" },
  { path: "/games/pipe-sort", widget: "games" },
  { path: "/sap-lab/daily", widget: "sap" },
  { path: "/focus", tab: "timer", widget: "focus" },
  { path: "/focus", tab: "stickies", widget: "host:my_stickies" },
  { path: "/lobby", widget: "lobby" },
  { path: "/radio", widget: "radio" },
  { path: "/profile", widget: "streak" },
];

/** The widget for a page and tab, or null for a page with nothing to pin (Home itself, Display). */
export function widgetForPage(path: string, tab: string | null, isOn: (feature: string) => boolean): WidgetKey | null {
  const page = PAGE_WIDGETS.filter((entry) => entry.path === path && widgetOn(WIDGETS[entry.widget], isOn));
  const match = page.find((entry) => entry.tab === tab) ?? (tab === null ? page[0] : undefined);
  return match?.widget ?? null;
}

/**
 * "Pin to Home" for the page on screen. Pinned means Home has a tile of the widget; pressing it
 * again takes the tile off. Hidden on pages with nothing to pin.
 */
export function PinButton() {
  const { basePath } = usePlazaLocation();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const features = useFeatures();
  const home = useHome();
  const write = useHomeWrite(saveHome);
  const [said, setSaid] = useState("");
  const path = (pathname.startsWith(basePath) ? pathname.slice(basePath.length) : pathname).replace(/\/+$/, "") || "/";
  const hosted = useHostWidgets();
  const found = widgetForPage(path, params.get("tab"), features.isOn);
  // A host widget can be pinned only while the host draws it.
  const widget = found && (!isHostWidget(found) || hosted[found]) ? found : null;
  if (!widget) return null;

  const board = home.data?.board;
  const pinned = isPinned(board, widget);
  const name = (isHostWidget(widget) ? hosted[widget]?.label : undefined) ?? WIDGETS[widget].name;
  const toggle = async () => {
    if (!board) return;
    const next = togglePin(board, widget);
    if (!next || !HomeBoard.safeParse(next).success) {
      setSaid("Home is full. Remove a widget there first.");
      return;
    }
    try {
      await write.mutateAsync(next);
      setSaid(pinned ? `${name} taken off Home.` : `${name} pinned to Home.`);
    } catch {
      setSaid("Couldn't change Home. Try again.");
    }
  };

  return (
    <>
      <Hint label={pinned ? `Shown on your Space home. Press to take ${name} off.` : "Shows on your Space home"}>
        <Button
          variant="ghost"
          size="sm"
          className="mr-auto"
          aria-pressed={pinned}
          disabled={!board || write.isPending}
          onClick={() => void toggle()}
        >
          {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          {pinned ? "Pinned to Home" : "Pin to Home"}
        </Button>
      </Hint>
      <span className="sr-only" role="status">
        {said}
      </span>
    </>
  );
}
