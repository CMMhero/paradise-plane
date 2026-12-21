import { useEffect } from "react";
import { setLobbyNameStyles } from "./name-style-canvas";
import { usePeopleStyles } from "./use-people-styles";

/**
 * Keeps the lobby canvas's name tags in step with what the people in the room wear. Call it once
 * with the subs of the room's directory (any change of people re-batches the lookup).
 */
export function useLobbyNameStyles(subs: readonly string[]) {
  const styles = usePeopleStyles(subs);
  useEffect(() => {
    setLobbyNameStyles(new Map(Object.entries(styles).map(([sub, worn]) => [sub, worn.name_style])));
  }, [styles]);
}
