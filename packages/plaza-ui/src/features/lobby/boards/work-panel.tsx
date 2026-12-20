import { Briefcase, X } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Hint } from "../../../components/ui/tooltip";
import { hasLobbyTools, useHostLobbyTools } from "../../../host-lobby-tools";
import { cn } from "../../../lib/utils";
import { LobbyToolsPanel } from "./lobby-tools-panel";

/** Whether the lobby offers its Work panel: only when the host serves some part of it. */
export const useHasWorkTools = (): boolean => hasLobbyTools(useHostLobbyTools());

export const WORK_PANEL_LABEL = "Work tools";

/** The Work panel as the lobby's side panel (or sheet), opened from the Apps menu. */
export function WorkPanel({
  onClose,
  closeTitle,
  compact,
}: {
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex items-center justify-between gap-2 border-b px-4 py-2", compact && "hidden")}>
        <h2 className="flex items-center gap-2 truncate text-16 font-semibold">
          <Briefcase className="size-4" aria-hidden /> {WORK_PANEL_LABEL}
        </h2>
        <Hint label={closeTitle}>
          <Button variant="ghost" size="icon" className="size-10" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <LobbyToolsPanel />
      </div>
    </div>
  );
}
