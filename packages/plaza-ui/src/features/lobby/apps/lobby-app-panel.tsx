import { ArrowLeft, ExternalLink, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ContextType, type ReactNode } from "react";
import {
  Router,
  UNSAFE_createMemoryHistory as createMemoryHistory,
  UNSAFE_DataRouterContext as DataRouterContext,
  UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_RouteContext as RouteContext,
  useHref,
  useRoutes,
} from "react-router";
import { Button } from "../../../components/ui/button";
import { usePlazaLocation } from "../../../plaza-context";
import { PLAZA_PAGE_ROUTES } from "../../../plaza-routes";
import { EmbeddedContext, type Embedded } from "./embedded";
import { appForPath, lobbyApp, type LobbyAppId } from "./lobby-apps";

export type LobbyAppPanelProps = {
  /** The app to show. Changing it opens that app's start page, unless the panel already shows that app. */
  app: LobbyAppId;
  /** A Plaza path to open (`/games?tab=sap-lab`). Used only when it belongs to `app`. */
  path?: string;
  onClose: () => void;
  /** A link inside moved the panel to another app. */
  onAppChange?: (app: LobbyAppId) => void;
  /** The Plaza path the panel shows now (only for paths under the mount). */
  onPathChange?: (path: string) => void;
};

const NO_ROUTE: ContextType<typeof RouteContext> = { outlet: null, matches: [], isDataRoute: false };

/**
 * Hides the host's router from what renders inside, so a second Router can start there. Router
 * refuses to render while a location is in context. The host's route context would make Routes
 * resolve under the host's match and, under a data router (Space), make `useNavigate` drive the
 * host's router. The data router contexts would answer hooks such as `useNavigation` for the host.
 */
function Detached({ children }: { children: ReactNode }) {
  return (
    <DataRouterContext.Provider value={null}>
      <DataRouterStateContext.Provider value={null}>
        <LocationContext.Provider value={null as unknown as ContextType<typeof LocationContext>}>
          <RouteContext.Provider value={NO_ROUTE}>{children}</RouteContext.Provider>
        </LocationContext.Provider>
      </DataRouterStateContext.Provider>
    </DataRouterContext.Provider>
  );
}

function PanelRoutes({ mount }: { mount: string }) {
  const routes = useMemo(() => [{ path: mount || "/", children: PLAZA_PAGE_ROUTES }], [mount]);
  return useRoutes(routes);
}

/** `/acme/plaza/games?tab=x` → `/games?tab=x` under mount `/acme/plaza`; `null` outside Plaza. */
function plazaPathOf(full: string, mount: string): string | null {
  if (!full.startsWith(mount)) return null;
  const rest = full.slice(mount.length);
  if (rest === "" || rest.startsWith("?")) return `/${rest}`;
  return rest.startsWith("/") ? rest : null;
}

function OpensOutside({ href }: { href: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-layer-1 p-4">
      <div className="flex flex-col gap-1">
        <p className="text-14 font-medium">This page opens outside the lobby</p>
        <p className="text-13 text-secondary">Open it in a new tab to stay in the room here.</p>
      </div>
      <Button asChild variant="outline" className="h-10">
        <a href={href} target="_blank" rel="noopener">
          <ExternalLink />
          Open in a new tab
        </a>
      </Button>
    </div>
  );
}

/**
 * One Plaza app inside the lobby: a header row and the app's pages under their own in-memory
 * router, so links, tabs and redirects inside move the panel and never take the person out of the
 * room. Shares the lobby's query cache, focus timer and radio player. Content only: the caller
 * positions it (side panel or sheet) and gives it a height.
 */
export function LobbyAppPanel({ app, path, onClose, onAppChange, onPathChange }: LobbyAppPanelProps) {
  const { basePath } = usePlazaLocation();
  const [history] = useState(() =>
    createMemoryHistory({ initialEntries: [`${basePath}${path ?? lobbyApp(app).start}`], v5Compat: true }),
  );
  const [view, setView] = useState({ action: history.action, location: history.location });
  useLayoutEffect(() => history.listen(({ action, location }) => setView({ action, location })), [history]);

  const full = view.location.pathname + view.location.search;
  const plazaPath = plazaPathOf(full, basePath);
  const shown = plazaPath === null ? null : appForPath(plazaPath);
  const newTabHref = useHref(full);

  useEffect(() => {
    const here = plazaPathOf(history.location.pathname + history.location.search, basePath) ?? "";
    if (path !== undefined && appForPath(path) === app) {
      if (here !== path) history.push(`${basePath}${path}`);
    } else if (appForPath(here) !== app) {
      history.push(`${basePath}${lobbyApp(app).start}`);
    }
  }, [app, path, basePath, history]);

  const callbacks = useRef({ onAppChange, onPathChange });
  useLayoutEffect(() => {
    callbacks.current = { onAppChange, onPathChange };
  });
  useEffect(() => {
    if (shown && shown !== app) callbacks.current.onAppChange?.(shown);
  }, [shown]); // oxlint-disable-line react-hooks/exhaustive-deps -- only a move inside the panel reports, not a new `app` prop
  useEffect(() => {
    if (plazaPath !== null) callbacks.current.onPathChange?.(plazaPath);
  }, [plazaPath]);

  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    body.current?.scrollTo?.({ top: 0 });
  }, [view.location.pathname]);

  const embedded = useMemo<Embedded>(
    () => ({
      app: shown,
      openApp: (id) => history.push(`${basePath}${lobbyApp(id).start}`),
      newTabHref,
    }),
    [shown, history, basePath, newTabHref],
  );

  const { icon: Icon, label } = lobbyApp(shown ?? app);
  return (
    <div className="flex h-full min-h-0 flex-col text-primary">
      <header className="flex shrink-0 items-center gap-1 px-2 py-1.5">
        {history.index > 0 && (
          <Button
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 pointer-coarse:size-11"
            aria-label="Back"
            onClick={() => history.go(-1)}
          >
            <ArrowLeft />
          </Button>
        )}
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-primary/10 text-accent-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        <h2 className="min-w-0 flex-1 truncate px-1 text-16 font-semibold">{label}</h2>
        <Button asChild variant="ghost" size="icon" className="size-10 shrink-0 pointer-coarse:size-11">
          <a href={newTabHref} target="_blank" rel="noopener" aria-label="Open in a new tab">
            <ExternalLink />
          </a>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 pointer-coarse:size-11"
          aria-label="Close"
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      <div ref={body} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 max-sm:p-3">
        <EmbeddedContext.Provider value={embedded}>
          <Detached>
            <Router location={view.location} navigationType={view.action} navigator={history}>
              {shown ? <PanelRoutes mount={basePath} /> : <OpensOutside href={newTabHref} />}
            </Router>
          </Detached>
        </EmbeddedContext.Provider>
      </div>
    </div>
  );
}
