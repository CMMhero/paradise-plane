import { X } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Hint } from "../../../components/ui/tooltip";
import { cn } from "../../../lib/utils";
import { lobbyTool, LobbyToolsPanel, type ToolSection } from "./lobby-tools-panel";

export { lobbyTool, useLobbyTools, type ToolSection } from "./lobby-tools-panel";

/** One work panel (new work item, wiki library, quick links, department work) as the lobby's side panel or sheet. */
export function WorkPanel({
  tool,
  onClose,
  closeTitle,
  compact,
}: {
  tool: ToolSection;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const { label, icon: Icon } = lobbyTool(tool);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex items-center justify-between gap-2 border-b px-4 py-2", compact && "hidden")}>
        <h2 className="flex min-w-0 items-center gap-2 truncate text-16 font-semibold">
          <Icon className="size-4 shrink-0" aria-hidden /> {label}
        </h2>
        <Hint label={closeTitle}>
          <Button variant="ghost" size="icon" className="size-10" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <LobbyToolsPanel tool={tool} />
      </div>
    </div>
  );
}
