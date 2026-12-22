import { Bell, BellRing } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { usePlazaLocation } from "../../plaza-context";
import { useMarkRead, useNotifications } from "./use-notifications";
import { describeDue } from "../common/time";
import { cn } from "../../lib/utils";

/** In-app notifications; opening one marks it read. */
export function NotificationBell() {
  const { href } = usePlazaLocation();
  const feed = useNotifications();
  const read = useMarkRead();
  const unread = feed.data?.unread ?? 0;
  const items = feed.data?.items ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        >
          {unread > 0 ? <BellRing /> : <Bell />}
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-accent-primary px-1 text-[0.65rem] leading-4 font-semibold text-on-color"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <div className="flex flex-wrap items-center justify-between gap-x-2 pr-1">
          <DropdownMenuLabel className="min-w-0">Notifications</DropdownMenuLabel>
          {unread > 0 && (
            <Button variant="ghost" size="xs" onClick={() => read.mutate({ all: true })}>
              Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="px-2 py-6 text-center text-14 text-secondary">Nothing yet.</p>
        ) : (
          <div className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain">
            {items.map((item) => {
              const body = (
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className={cn("line-clamp-2", item.read_at === null && "font-semibold")}>{item.title}</span>
                  {item.body && <span className="line-clamp-2 text-12 text-secondary">{item.body}</span>}
                  <span className="text-12 text-secondary">{describeDue(new Date(item.created_at), new Date())}</span>
                </span>
              );
              return (
                <DropdownMenuItem
                  key={item.id}
                  asChild={Boolean(item.link)}
                  onSelect={() => item.read_at === null && read.mutate({ ids: [item.id] })}
                >
                  {item.link ? <Link to={href(`/${item.link.replace(/^\/+/, "")}`)}>{body}</Link> : body}
                </DropdownMenuItem>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
