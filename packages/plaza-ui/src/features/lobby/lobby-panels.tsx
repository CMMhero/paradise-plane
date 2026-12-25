import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ComponentProps, type ComponentType } from "react";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import {
  COLLECTION_ME_KEY,
  COLLECTION_FRESH_MS,
  fetchCollectionMe,
  fetchPresets,
  PRESETS_KEY,
} from "../../lib/collection-api";
import { fetchInventory, INVENTORY_KEY } from "./inventory-api";
import { whenIdle } from "../../lib/when-idle";
import { PanelHeader } from "./panel-header";

type Panels = typeof import("./you-panels");

let loaded: Panels | null = null;
let loading: Promise<Panels> | null = null;
/** The look editor, the inventory and the showcase, asked for once; a load that failed may be tried again. */
export const loadYouPanels = (): Promise<Panels> =>
  (loading ??= import("./you-panels").then(
    (panels) => (loaded = panels),
    (error: unknown) => {
      loading = null;
      throw error;
    },
  ));

type Closing = { onClose?: () => void; closeTitle?: string; compact?: boolean };

/** The panel's frame while its code is on the way: it is fetched ahead, so this is for the quickest hands. */
export function PanelShell({
  heading,
  gone = false,
  onClose,
  closeTitle = "Close",
  compact = false,
}: Closing & { heading: string; gone?: boolean }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader heading={heading} onClose={onClose ?? (() => {})} closeTitle={closeTitle} compact={compact} />
      {gone ? (
        <div role="alert" className="flex flex-col items-start gap-3 p-4 text-13">
          <p>This did not load. Reload to get the latest version.</p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      ) : (
        <div role="status" aria-label="Loading" className="flex flex-col gap-3 p-3">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-9 rounded-full" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      )}
    </div>
  );
}

/**
 * The panel itself, in its first draw when its code is here. Not `lazy`: React shows a fallback first even
 * then, and beside a room that draws every frame it takes its time to come back to it.
 */
const framed = <P extends Closing>(heading: string, pick: (panels: Panels) => ComponentType<P>) =>
  function YouPanel(props: P) {
    const [panels, setPanels] = useState(loaded);
    const [gone, setGone] = useState(false);
    useEffect(() => {
      if (panels) return;
      let open = true;
      loadYouPanels().then(
        (next) => open && setPanels(next),
        () => open && setGone(true),
      );
      return () => {
        open = false;
      };
    }, [panels]);
    if (!panels) {
      const { onClose, closeTitle, compact } = props;
      return <PanelShell {...{ heading, gone, onClose, closeTitle, compact }} />;
    }
    const Panel = pick(panels);
    return <Panel {...props} />;
  };

export const AvatarCustomiser = framed<ComponentProps<Panels["AvatarCustomiser"]>>(
  "Your look",
  (p) => p.AvatarCustomiser,
);
export const InventoryPanel = framed<ComponentProps<Panels["InventoryPanel"]>>("Inventory", (p) => p.InventoryPanel);
export const ShowcasePanel = framed<ComponentProps<Panels["ShowcasePanel"]>>("Showcase", (p) => p.ShowcasePanel);
export const GuidePanel = framed<ComponentProps<Panels["GuidePanel"]>>("Pipo", (p) => p.GuidePanel);

/** Long enough for the room to have drawn and the first chat to be in. */
const AHEAD_MS = 2_500;

/**
 * Once the lobby stands, fetches ahead what the panels about you need: their code and what you own. Opened
 * after that, they show at once.
 */
export function useYouPanelsAhead() {
  const client = useQueryClient();
  useEffect(() => {
    let open = true;
    // One after the other, each when the page has a moment: the room and your first steps come first.
    const ahead = async () => {
      const staleTime = COLLECTION_FRESH_MS;
      for (const load of [
        loadYouPanels,
        () => client.prefetchQuery({ queryKey: INVENTORY_KEY, queryFn: fetchInventory, staleTime }),
        () => client.prefetchQuery({ queryKey: PRESETS_KEY, queryFn: fetchPresets, staleTime }),
        () => client.prefetchQuery({ queryKey: COLLECTION_ME_KEY, queryFn: fetchCollectionMe, staleTime }),
      ]) {
        await whenIdle();
        if (!open) return;
        await load();
      }
    };
    // A failure here is met, and shown, when the panel opens.
    const timer = setTimeout(() => void ahead().catch(() => {}), AHEAD_MS);
    return () => {
      open = false;
      clearTimeout(timer);
    };
  }, [client]);
}
