import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { ExpandButton, headerButton } from "./panel-header";

/** The three tabs of the lobby's one social panel: the room's chat, direct messages, and who is online. */
export type SocialTab = "chat" | "messages" | "people";

export const SOCIAL_TAB_LABEL: Record<SocialTab, string> = {
  chat: "Chat",
  messages: "Messages",
  people: "People",
};

type Props = {
  tab: SocialTab;
  onTab: (tab: SocialTab) => void;
  onClose: () => void;
  /** The close button's tooltip (with the Esc key when a keyboard is at hand). */
  closeTitle: string;
  /** A short stage (a phone on its side): tighter padding so the room keeps the height. */
  compact: boolean;
  /** Unread room chat lines and unread direct messages, as badges on their tabs. */
  unread: { chat: number; messages: number };
  /** People online in every room, shown beside the People tab. */
  onlineCount: number;
  chat: ReactNode;
  /** The host's direct messages; null leaves the tab out (Plaza on its own, or Space's Chat off). */
  messages: ReactNode | null;
  people: ReactNode;
};

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <>
      <span
        aria-hidden
        className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent-primary px-1 text-[10px] leading-none font-semibold text-on-color tabular-nums"
      >
        {count > 9 ? "9+" : count}
      </span>
      <span className="sr-only">, {count} unread</span>
    </>
  );
}

/**
 * Chat, Messages and People in one panel, one tab each, behind the single chat button of the
 * action bar. T, M and P open it on their tab. Only the open tab's body is mounted, so the chat
 * box still takes focus when its tab opens and the host's message thread stays unmounted when hidden.
 */
export function SocialPanel({
  tab,
  onTab,
  onClose,
  closeTitle,
  compact,
  unread,
  onlineCount,
  chat,
  messages,
  people,
}: Props) {
  const tabs: SocialTab[] = messages ? ["chat", "messages", "people"] : ["chat", "people"];
  const shown = tabs.includes(tab) ? tab : "chat";

  return (
    <Tabs
      value={shown}
      onValueChange={(value) => onTab(value as SocialTab)}
      className="flex h-full min-h-0 flex-col gap-0"
    >
      <div
        data-panel-header
        className={cn(
          "flex shrink-0 items-center gap-0.5 border-b border-subtle pr-1.5 pl-2",
          compact ? "min-h-11" : "min-h-12",
        )}
      >
        <TabsList
          aria-label="Chat, messages and people"
          className={cn(
            "mr-1 grid min-w-0 flex-1 overflow-visible sm:w-full",
            messages ? "grid-cols-[1fr_auto_auto]" : "grid-cols-2",
          )}
        >
          {tabs.map((id) => (
            <TabsTrigger
              key={id}
              value={id}
              className="min-w-0 gap-1 px-2 text-13 sm:h-9 sm:flex-1 pointer-coarse:h-11 sm:pointer-coarse:h-11"
            >
              <span className="truncate">{SOCIAL_TAB_LABEL[id]}</span>
              {id === "people" ? (
                <span className="text-12 font-regular text-tertiary tabular-nums">
                  <span className="sr-only">, </span>
                  {onlineCount}
                  <span className="sr-only"> online</span>
                </span>
              ) : (
                <Badge count={unread[id]} />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <ExpandButton />
        <Hint label={closeTitle}>
          <Button
            variant="ghost"
            size="icon"
            className={headerButton}
            aria-label="Close"
            aria-keyshortcuts={closeTitle === "Close" ? undefined : "Escape"}
            onClick={onClose}
          >
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      <TabsContent value="chat" className={cn("min-h-0 flex-1 gap-0", compact ? "p-2" : "p-3")}>
        {chat}
      </TabsContent>
      {messages && (
        <TabsContent value="messages" className="min-h-0 flex-1 gap-0">
          {messages}
        </TabsContent>
      )}
      <TabsContent value="people" className={cn("min-h-0 flex-1 overflow-y-auto", compact ? "p-2" : "p-3")}>
        {people}
      </TabsContent>
    </Tabs>
  );
}
