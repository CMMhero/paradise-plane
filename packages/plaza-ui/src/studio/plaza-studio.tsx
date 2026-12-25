import { CollectionStudio, isItemGift, SERIES, type ItemPackKind } from "@plaza/contracts";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Router, UNSAFE_createMemoryHistory as createMemoryHistory, useRoutes, type RouteObject } from "react-router";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { TooltipProvider } from "../components/ui/tooltip";
import { createApiClient, DEFAULT_API_BASE, setApiClient } from "../lib/api-client";
import { Detached } from "../lib/detached-router";
import { CollectionPage } from "../pages/collection/collection-page";
import { ItemPackStage } from "../pages/collection/item-pack-stage";
import { ItemShopPage } from "../pages/collection/item-shop-page";
import { OpenPacksPage } from "../pages/collection/open-packs-page";
import { PlazaLocationProvider, serverBaseOf } from "../plaza-context";
import { StudioPackCover, studioPackHint, studioPackName, StudioPackPicker } from "./pack-picker";
import { createSandbox, STUDIO_NAME, type Sandbox, type StudioMode, type StudioPack } from "./sandbox";
import "./studio.css";

export type PlazaStudioProps = {
  /** The answer of `GET /api/collection/admin/studio`, however the host gets it. */
  loadCollection: () => Promise<unknown>;
  /** Plaza's API base, for the public card pictures only. Default `/plaza/api`. */
  apiBase?: string;
  /** Forces Plaza's `dark:` styles; leave it out where the host sets `<html data-theme>`. */
  theme?: "light" | "dark";
  /** Shows "Send this pack" beside the chosen pack. The studio itself never sends anything. */
  onSend?: (pack: StudioPack) => void;
};

const VIEWS = [
  { path: "/collection", label: "Collection" },
  { path: "/collection/shop", label: "Item shop" },
  { path: "/packs", label: "Open packs" },
] as const;
const MODES: readonly { mode: StudioMode; label: string }[] = [
  { mode: "everything", label: "Everything owned" },
  { mode: "new", label: "New member" },
];
const MAX_PACKS = 20;
const HAS_UNRELEASED = SERIES.some((series) => !series.released);

/** Item packs one after the other on the real stage. */
function ItemPackRun({ ids, kind, onDone }: { ids: readonly string[]; kind: ItemPackKind; onDone: () => void }) {
  const [at, setAt] = useState(0);
  const left = ids.length - at - 1;
  return (
    <div className="tcg-root">
      <ItemPackStage
        key={ids[at]}
        packId={ids[at]!}
        kind={kind}
        name={STUDIO_NAME}
        nextPack={left > 0 ? { left, open: () => setAt(at + 1) } : null}
        onDone={onDone}
      />
    </div>
  );
}

type Run = { pack: StudioPack; ids: readonly string[] };

function PacksView({ sandbox, onSend }: { sandbox: Sandbox; onSend?: PlazaStudioProps["onSend"] }) {
  const queries = useQueryClient();
  const [pack, setPack] = useState<StudioPack>({ kind: "standard", category: null });
  const [count, setCount] = useState(1);
  const [unreleased, setUnreleased] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const countOk = Number.isInteger(count) && count >= 1 && count <= MAX_PACKS;

  const open = () => {
    const ids = sandbox.stock(pack, count, { unreleased });
    // The last run's pack list must not reach the new stage, even for a frame.
    queries.removeQueries({ queryKey: ["cards", "me"] });
    void queries.invalidateQueries();
    setRun({ pack, ids });
  };
  // Once the stage stands above the picker: scrolling before that would leave it out of sight.
  useEffect(() => {
    if (run) top.current?.scrollIntoView?.({ block: "start" });
  }, [run]);

  return (
    <div ref={top} className="flex flex-col gap-5">
      {run &&
        (isItemGift(run.pack.kind) ? (
          <ItemPackRun key={run.ids[0]} ids={run.ids} kind={run.pack.kind} onDone={() => setRun(null)} />
        ) : (
          <OpenPacksPage key={run.ids[0]} />
        ))}
      <Card className="studio-chosen flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="studio-chosen">
        <StudioPackCover pack={pack} className="shrink-0" />
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          <h2 className="text-14 font-semibold">{studioPackName(pack)}</h2>
          <p className="text-13 text-secondary">{studioPackHint(pack)}</p>
          {HAS_UNRELEASED && !isItemGift(pack.kind) && (
            <Label className="mt-1 flex items-center gap-2 text-13">
              <Switch checked={unreleased} onCheckedChange={setUnreleased} />
              Include cards not released yet
            </Label>
          )}
        </div>
        <Label className="flex items-center gap-2 text-13">
          Packs
          <Input
            type="number"
            min={1}
            max={MAX_PACKS}
            value={Number.isNaN(count) ? "" : count}
            onChange={(event) => setCount(event.target.valueAsNumber)}
            aria-invalid={!countOk}
            className="w-20"
          />
        </Label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={open} disabled={!countOk} data-testid="studio-open">
            {count > 1 && countOk ? `Open ${count} packs` : "Open pack"}
          </Button>
          {onSend && (
            <Button variant="outline" onClick={() => onSend(pack)} data-testid="studio-send">
              Send this pack
            </Button>
          )}
        </div>
      </Card>
      <StudioPackPicker value={pack} onChange={setPack} />
    </div>
  );
}

function Elsewhere() {
  return (
    <Card>
      <p className="text-13 text-secondary">This part only works in Plaza itself, with a signed-in member.</p>
    </Card>
  );
}

function StudioRoutes({ sandbox, onSend }: { sandbox: Sandbox; onSend?: PlazaStudioProps["onSend"] }) {
  const routes = useMemo<RouteObject[]>(
    () => [
      { path: "/collection", element: <CollectionPage /> },
      { path: "/collection/shop", element: <ItemShopPage /> },
      { path: "/collection/open", element: <OpenPacksPage /> },
      { path: "/packs", element: <PacksView sandbox={sandbox} onSend={onSend} /> },
      { path: "*", element: <Elsewhere /> },
    ],
    [sandbox, onSend],
  );
  return useRoutes(routes);
}

function StudioBody({ sandbox, onSend }: { sandbox: Sandbox; onSend?: PlazaStudioProps["onSend"] }) {
  const queries = useQueryClient();
  const [mode, setMode] = useState<StudioMode>("everything");
  const [history] = useState(() => createMemoryHistory({ initialEntries: ["/collection"], v5Compat: true }));
  const [view, setView] = useState({ action: history.action, location: history.location });
  useLayoutEffect(() => history.listen(({ action, location }) => setView({ action, location })), [history]);
  const { pathname } = view.location;
  const tab = VIEWS.find((v) => v.path === pathname)?.path ?? "";

  const showAs = (next: StudioMode) => {
    sandbox.reset(next);
    setMode(next);
    void queries.resetQueries();
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(path) => history.push(path)}>
          <TabsList aria-label="Studio">
            {VIEWS.map((v) => (
              <TabsTrigger key={v.path} value={v.path}>
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div role="group" aria-label="Show the collection as" className="flex flex-wrap gap-2">
          {MODES.map((option) => (
            <Button
              key={option.mode}
              size="sm"
              variant={option.mode === mode ? "default" : "outline"}
              aria-pressed={option.mode === mode}
              onClick={() => showAs(option.mode)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="plaza-page @container/page flex min-w-0 flex-col gap-4" key={mode}>
        <Detached>
          <Router location={view.location} navigationType={view.action} navigator={history}>
            <StudioRoutes sandbox={sandbox} onSend={onSend} />
          </Router>
        </Detached>
      </div>
    </div>
  );
}

function Studio({ loadCollection, apiBase = DEFAULT_API_BASE, onSend }: PlazaStudioProps) {
  const studio = useQuery({
    queryKey: ["studio"],
    queryFn: async () => createSandbox({ data: CollectionStudio.parse(await loadCollection()) }),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const [pages] = useState(() => new QueryClient());
  const sandbox = studio.data;
  const client = useMemo(
    () => sandbox && createApiClient({ apiBase, getToken: async () => null, fetch: sandbox.fetch }),
    [sandbox, apiBase],
  );
  if (studio.isError)
    return (
      <Card className="flex flex-col items-start gap-3">
        <p className="text-13 text-danger-primary" role="alert">
          {messageOf(studio.error) ?? "Could not load the collection."}
        </p>
        <Button variant="outline" size="sm" onClick={() => void studio.refetch()}>
          Try again
        </Button>
      </Card>
    );
  if (!sandbox || !client) return <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />;
  setApiClient(client);
  return (
    <QueryClientProvider client={pages}>
      <PlazaLocationProvider
        value={{ basePath: "", workspaceSlug: "", mode: "app", serverBase: serverBaseOf(client.apiBase) }}
      >
        <TooltipProvider>
          <StudioBody sandbox={sandbox} onSend={onSend} />
        </TooltipProvider>
      </PlazaLocationProvider>
    </QueryClientProvider>
  );
}

/** A host may reject with `{ error: "..." }` instead of an Error. */
const messageOf = (error: unknown): string | null => {
  const text = (error as { error?: unknown } | null)?.error;
  return typeof text === "string" ? text : null;
};

/**
 * The real Collection, item shop and pack stages over a pretend member, for a host with no Plaza sign-in (Space's
 * God Mode). Everything runs in the browser's memory (`sandbox.ts`): nothing is saved, paid or sent. Mounts no
 * lobby, realtime or toasters, and keeps its own router, so its links never move the host. Use one Plaza root per
 * page: the API client is shared (`setApiClient`).
 */
export function PlazaStudio(props: PlazaStudioProps) {
  const [queries] = useState(() => new QueryClient());
  return (
    <div className="plaza-app text-primary" data-theme={props.theme} data-testid="plaza-studio">
      <QueryClientProvider client={queries}>
        <Studio {...props} />
      </QueryClientProvider>
    </div>
  );
}
