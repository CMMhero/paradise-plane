import type { ContextType, ReactNode } from "react";
import {
  UNSAFE_DataRouterContext as DataRouterContext,
  UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_RouteContext as RouteContext,
} from "react-router";

const NO_ROUTE: ContextType<typeof RouteContext> = { outlet: null, matches: [], isDataRoute: false };

/**
 * Hides the host's router from what renders inside, so a second Router can start there. Router
 * refuses to render while a location is in context. The host's route context would make Routes
 * resolve under the host's match and, under a data router (Space), make `useNavigate` drive the
 * host's router. The data router contexts would answer hooks such as `useNavigation` for the host.
 */
export function Detached({ children }: { children: ReactNode }) {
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
