import { PanelHeader } from "../panel-header";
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
      <PanelHeader
        icon={<Icon />}
        heading={<span className="truncate">{label}</span>}
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      {/* Its own box per panel: the next one starts at its top, not where "Go to" was scrolled. */}
      <div key={tool} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <LobbyToolsPanel tool={tool} />
      </div>
    </div>
  );
}
