/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman Space di dalam lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `HostPage` of `hostLobbyTools`: a whole Space page in the lobby's page window. The real route
 * components run under their own in-memory router, inside the same React tree as the lobby, so they
 * share the sign-in, stores, caches, live sockets and a running call. Not an iframe: that would load
 * all of Space a second time (a second socket, second ringing) and needs the `X-Frame-Options: DENY`
 * header taken off. Links, tabs and redirects inside move the window, never the lobby. What a person
 * may open stays the pages' and the API's own decision.
 */

import type { ContextType, MouseEvent, ReactNode } from "react";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import {
  createMemoryRouter,
  Outlet,
  UNSAFE_DataRouterContext as DataRouterContext,
  UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_RouteContext as RouteContext,
  useHref,
  useLocation,
  useParams,
  useRouteError,
} from "react-router";
import { ExternalLink } from "lucide-react";
import { AppWindowContext } from "@plane/hooks";
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
// components
import { LogoSpinner } from "@/components/common/logo-spinner";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { ParadiseModuleGate } from "@/components/paradise/module-gate";
// hooks
import { useRouterParams } from "@/hooks/store/use-router-params";
// local
import { lobbyPageRoutes } from "./lobby-page-routes";
import { StartedRouter } from "./started-router";

/** `HostPageProps` of @plaza/ui, whose vendored copy gets the type with the next Plaza sync. */
export type TLobbyPageProps = {
  href: string;
  /** Where the window is now, and a step back inside it when there is one. */
  onPage: (page: { href: string; back: (() => void) | null }) => void;
};

/**
 * Space's stores read the open department, view and so on from the address. While the window shows
 * a page, that is the window's address.
 */
function SyncStores() {
  const params = useParams();
  const { setQuery } = useRouterParams();
  useLayoutEffect(() => setQuery(params), [params, setQuery]);
  return null;
}

const FramePage = observer(function FramePage() {
  return (
    <>
      <SyncStores />
      <main className="relative flex size-full flex-col overflow-hidden bg-surface-1">
        <ParadiseModuleGate>
          <Outlet />
        </ParadiseModuleGate>
      </main>
    </>
  );
});

const FrameSettings = observer(function FrameSettings() {
  return (
    <>
      <SyncStores />
      <main className="relative flex size-full flex-col overflow-hidden">
        <ContentWrapper className="w-full bg-surface-1 md:flex">
          <div className="size-full overflow-hidden">
            <ParadiseModuleGate>
              <Outlet />
            </ParadiseModuleGate>
          </div>
        </ContentWrapper>
      </main>
    </>
  );
});

function NewTabCard({ message }: { message: string }) {
  const { t } = useTranslation();
  const { pathname, search, hash } = useLocation();
  const href = useHref({ pathname, search, hash });
  return (
    <div className="grid size-full place-items-center bg-surface-1 p-6">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <p className="text-14 text-secondary">{message}</p>
        <a href={href} target="_blank" rel="noopener" className={getButtonStyling("secondary", "lg")}>
          <ExternalLink className="size-3.5" />
          {t("open_in_new_tab")}
        </a>
      </div>
    </div>
  );
}

function Outside() {
  const { t } = useTranslation();
  return <NewTabCard message={t("plaza.lobby_tools.page_outside")} />;
}

/** While the first page's code and data arrive. */
function Loading() {
  return (
    <div className="grid size-full place-items-center bg-surface-1">
      <LogoSpinner />
    </div>
  );
}

/** One page failing must not take the lobby down. */
function PageError() {
  const { t } = useTranslation();
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);
  return <NewTabCard message={t("plaza.lobby_tools.page_failed")} />;
}

/** Hides Space's router, so the window's own can start inside it (a Router refuses to nest). */
const NO_ROUTE: ContextType<typeof RouteContext> = { outlet: null, matches: [], isDataRoute: false };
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

const pathOf = ({ pathname, search, hash }: { pathname: string; search: string; hash: string }) =>
  pathname + search + hash;

export function LobbyPage({ href, onPage }: TLobbyPageProps) {
  const host = useContext(DataRouterContext)?.router;
  const params = useParams();
  const { setQuery } = useRouterParams();
  const [router] = useState(() =>
    host
      ? createMemoryRouter(
          [
            {
              id: "lobby-page",
              ErrorBoundary: PageError,
              children: lobbyPageRoutes(host.routes, { page: FramePage, settings: FrameSettings }, Outside),
            },
          ],
          { initialEntries: [href], basename: host.basename }
        )
      : null
  );
  /** Entries under the one that shows. The memory history does not say. */
  const depth = useRef(0);
  const report = useRef(onPage);
  useLayoutEffect(() => {
    report.current = onPage;
  });

  useEffect(() => {
    if (!router) return;
    let shown = router.state.location.key;
    const tell = () =>
      report.current({
        href: pathOf(router.state.location),
        back: depth.current > 0 ? () => void router.navigate(-1) : null,
      });
    tell();
    return router.subscribe(({ location, historyAction }) => {
      if (location.key === shown) return;
      shown = location.key;
      if (historyAction === "PUSH") depth.current += 1;
      else if (historyAction === "POP") depth.current = Math.max(0, depth.current - 1);
      tell();
    });
  }, [router]);

  // The lobby asks for another page (the Go to list, a "See all" link) while the window is open.
  const asked = useRef(href);
  useEffect(() => {
    if (!router || asked.current === href) return;
    asked.current = href;
    void router.navigate(href);
  }, [router, href]);

  // Leaving gives the lobby its address and its title back. The router itself is left to the
  // garbage collector: under StrictMode this cleanup also runs while the window stays.
  const outer = useRef(params);
  useLayoutEffect(() => {
    outer.current = params;
  });
  useEffect(() => {
    const title = document.title;
    return () => {
      setQuery(outer.current);
      document.title = title;
    };
  }, [setQuery]);

  /** A plain `<a href>` to a Space page would load it over the lobby: the window goes there instead. */
  const onClick = (event: MouseEvent) => {
    if (!router || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest?.("a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return;
    if (link.target && link.target !== "_self") return;
    const slug = params.workspaceSlug;
    if (link.origin !== window.location.origin || !slug || !`${link.pathname}/`.startsWith(`/${slug}/`)) return;
    event.preventDefault();
    void router.navigate(pathOf(link));
  };

  // The page lays itself out for this window, not for the screen (see useAppWindowWidth).
  const [width, setWidth] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width));
    const sizes = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    sizes.observe(el);
    return () => sizes.disconnect();
  }, []);

  if (!router) return null;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- only catches the clicks of links inside
    <div
      ref={frame}
      data-app-window
      className="size-full"
      // `contain`: what a page fixes to the screen stays inside its window.
      style={{ containerName: "app-window", containerType: "inline-size", contain: "layout" }}
      onClick={onClick}
    >
      <AppWindowContext.Provider value={width}>
        <Detached>
          <StartedRouter router={router} fallback={<Loading />} />
        </Detached>
      </AppWindowContext.Provider>
    </div>
  );
}
