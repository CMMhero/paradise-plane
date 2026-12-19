import { isFeatureOn } from "@plaza/contracts";
import { useContext, useMemo } from "react";
import { isAreaOn, navFor, type NavItem } from "../data/nav";
import { PlazaFeaturesContext } from "../plaza-context";
import { useMe } from "./use-me";

/**
 * Which Plaza features are on for the signed-in person. A feature is on only when both the host
 * (`PlazaApp`'s `features` prop) and the server (`/me`) leave it on; a source that says nothing
 * (no prop, no claim, `/me` not loaded yet) leaves everything on.
 */
export function useFeatures() {
  const fromHost = useContext(PlazaFeaturesContext);
  const fromServer = useMe().data?.features ?? null;
  return useMemo(() => {
    const isOn = (key: string) => isFeatureOn(fromHost, key) && isFeatureOn(fromServer, key);
    return {
      isOn,
      /** Whether an area of `NAV` shows: any of its features is on. */
      isAreaOn: (item: Pick<NavItem, "features">) => isAreaOn(item, fromHost) && isAreaOn(item, fromServer),
      /** The nav entries that show. */
      nav: navFor(fromHost).filter((item) => isAreaOn(item, fromServer)),
    };
  }, [fromHost, fromServer]);
}
