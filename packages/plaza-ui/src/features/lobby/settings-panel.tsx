import { Settings } from "lucide-react";
import { useState } from "react";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import type { SessionView } from "./lobby-session";
import { PanelHeader } from "./panel-header";
import { lobbySession } from "./use-lobby-session";

type Props = { view: Pick<SessionView, "me">; onClose: () => void; closeTitle: string; compact: boolean };

/** The lobby's own settings, apart from how you look: Apps > Settings, or /settings. */
export function SettingsPanel({ view, onClose, closeTitle, compact }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader
        icon={<Settings />}
        heading="Lobby settings"
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <StayOnline view={view} />
      </div>
    </div>
  );
}

function StayOnline({ view }: Pick<Props, "view">) {
  const [failed, setFailed] = useState(false);
  const on = view.me?.stay_online ?? true;
  return (
    <Label className="min-h-10 cursor-pointer items-start gap-3 rounded-lg bg-layer-1 p-3 font-regular">
      <Switch
        className="mt-0.5"
        checked={on}
        disabled={!view.me}
        onCheckedChange={(checked) => {
          setFailed(false);
          lobbySession()
            .saveSettings({ stay_online: checked })
            .catch(() => setFailed(true));
        }}
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-14 font-medium">Stay in the lobby while I'm online</span>
        <span className="text-12 leading-snug text-secondary">
          {failed
            ? "That did not save. Try again."
            : "You stay in your room on every Space page, and chat keeps coming in. Off: you leave when you close the lobby."}
        </span>
      </span>
    </Label>
  );
}
