import { useFeatures } from "../../hooks/use-features";
import { useHoldLobby } from "./use-lobby-session";

/**
 * Keeps the signed-in person in the lobby from any Plaza root in the host (the radio and lobby
 * buttons in Space's header, Plaza's own pages, the home board), with no canvas. Every root holds
 * the same tab session, so however many are mounted there is one socket and one character. The
 * person's "stay in the lobby while I'm online" switch (on unless they turned it off) still
 * decides; the session reports them away while the tab is hidden or unused.
 */
export function LobbyAutoPresence() {
  return useFeatures().isOn("lobby") ? <HoldPresence /> : null;
}

function HoldPresence() {
  useHoldLobby("presence");
  return null;
}
