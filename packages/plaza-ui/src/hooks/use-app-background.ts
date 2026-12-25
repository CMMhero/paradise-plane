import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { appBackground } from "../components/cosmetics/app-backdrop";
import { useOwnStyles } from "../components/cosmetics/use-people-styles";
import { STYLES_CHANGED_EVENT } from "../lib/collection-api";
import { useMe } from "./use-me";

/** The background the signed-in person shows behind the app, or null: off, none worn, or not loaded yet. */
export const useAppBackground = (): string | null => appBackground(useOwnStyles(useMe().data?.sub));

/**
 * For a host shell outside `PlazaApp`, with a query client of its own (the dev host): reads the styles again when
 * something else is worn, as Space does.
 */
export function useFollowStyleChanges(): void {
  const client = useQueryClient();
  useEffect(() => {
    const refresh = () => void client.invalidateQueries({ queryKey: ["collection", "styles"] });
    window.addEventListener(STYLES_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(STYLES_CHANGED_EVENT, refresh);
  }, [client]);
}
