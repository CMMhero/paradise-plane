import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router";
import { lobbyOpenFromSearch, type LobbyOpen } from "./lobby-open-param";

/** Calls `open` when a link with `?open=` is followed while the lobby is up. Its first address is the page's own. */
export function useLobbyOpen(open: (what: LobbyOpen) => void) {
  const { key, search } = useLocation();
  const latest = useRef(open);
  useLayoutEffect(() => {
    latest.current = open;
  });
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    const what = lobbyOpenFromSearch(search);
    if (what) latest.current(what);
  }, [key, search]);
}
