import { ExternalLink, Globe } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Hint } from "../../../components/ui/tooltip";
import type { HostPageState } from "../../../host-lobby-tools";
import { useHostLobbyTools } from "../../../host-lobby-tools";
import { safeHref } from "../../../lib/safe-href";
import { headerButton, PanelHeader } from "../panel-header";

/**
 * A page of the host, whole, in the lobby's page window (the widest panel, stage-regions.ts). The
 * host renders it (`HostPage`) with its own header and toolbar; this is the window round it: a step
 * back inside the page, the same page in a new tab, and close.
 */
export function HostPagePanel({
  href,
  onClose,
  closeTitle,
  compact,
}: {
  href: string;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const tools = useHostLobbyTools();
  const [page, setPage] = useState<HostPageState>({ href, back: null });
  const Page = tools?.HostPage;
  return (
    <div data-lobby-app className="flex h-full min-h-0 flex-col">
      <PanelHeader
        icon={<Globe />}
        heading={<span className="truncate">{tools?.hostName ?? "Page"}</span>}
        onBack={page.back ?? undefined}
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
        actions={
          <Hint label="Open in a new tab">
            <Button asChild variant="ghost" size="icon" className={headerButton}>
              <a href={safeHref(page.href)} target="_blank" rel="noopener" aria-label="Open in a new tab">
                <ExternalLink />
              </a>
            </Button>
          </Hint>
        }
      />
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        {Page && <Page href={href} onPage={setPage} />}
      </div>
    </div>
  );
}
