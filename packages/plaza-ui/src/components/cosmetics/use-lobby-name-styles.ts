import { titleText } from "@plaza/contracts";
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
    const entries = Object.entries(styles);
    setLobbyNameStyles(
      new Map(entries.map(([sub, worn]) => [sub, worn.name_style])),
      new Map(
        entries.flatMap(([sub, worn]) => {
          const text = titleText(worn.title);
          return text ? [[sub, text] as const] : [];
        }),
      ),
    );
  }, [styles]);
}
