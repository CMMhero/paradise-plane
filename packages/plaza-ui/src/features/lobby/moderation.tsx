import type { LobbyPerson, ModerationAction, ModerationRecord } from "@plaza/contracts";
import { ChevronDown, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useLiftModeration, useModerate, useModeration } from "./use-lobby";

export const MODERATION_MINUTES = [5, 15, 60, 240] as const;
const minutesText = (minutes: number) =>
  minutes >= 60 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minutes`;

type Moderated = Pick<LobbyPerson, "sub" | "name">;
type Pending = { person: Moderated; action: ModerationAction; minutes: number };

/**
 * A "Moderate" menu for one person (an expanded people-list row, the person card), with a confirm
 * before anything happens. `className` sizes the trigger for where it sits (44px touch target).
 */
export function ModerateMenu({ person, className }: { person: Moderated; className?: string }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const moderate = useModerate();
  const ask = (action: ModerationAction, minutes: number) => {
    moderate.reset();
    setPending({ person, action, minutes });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className={cn("h-11 gap-1 max-sm:h-11", className)}
            aria-label={`Moderate ${person.name}`}
          >
            <ShieldAlert aria-hidden />
            Moderate
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {(["mute", "kick"] as const).map((action, index) => (
            <div key={action}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{action === "mute" ? "Mute chat for" : "Remove from lobby for"}</DropdownMenuLabel>
              {MODERATION_MINUTES.map((minutes) => (
                <DropdownMenuItem key={minutes} onSelect={() => ask(action, minutes)}>
                  {minutesText(minutes)}
                </DropdownMenuItem>
              ))}
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          {pending && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {pending.action === "mute" ? "Mute" : "Remove"} {pending.person.name}?
                </DialogTitle>
                <DialogDescription>
                  {pending.action === "mute"
                    ? `They can still walk around but cannot chat or emote for ${minutesText(pending.minutes)}.`
                    : `They leave the lobby now and cannot come back for ${minutesText(pending.minutes)}.`}
                </DialogDescription>
              </DialogHeader>
              {moderate.isError && <p className="text-14 text-danger-primary">That did not go through. Try again.</p>}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPending(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={moderate.isPending}
                  onClick={() =>
                    moderate.mutate(
                      { sub: pending.person.sub, action: pending.action, minutes: pending.minutes, reason: "" },
                      { onSuccess: () => setPending(null) },
                    )
                  }
                >
                  {pending.action === "mute" ? "Mute" : "Remove"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function RecordRow({ record }: { record: ModerationRecord }) {
  const lift = useLiftModeration();
  return (
    <li className="flex items-center justify-between gap-2 text-14">
      <span className="min-w-0">
        <span className="block truncate">{record.name}</span>
        <span className="block text-12 text-secondary">
          {record.action === "mute" ? "Muted" : "Removed"} until {clockText(new Date(record.until))}
        </span>
      </span>
      <Button
        variant="outline"
        size="xs"
        disabled={lift.isPending}
        onClick={() => lift.mutate(record.id)}
        aria-label={`Lift ${record.action} for ${record.name}`}
      >
        Lift
      </Button>
    </li>
  );
}

/** Mutes and kicks that are still running, for admins. */
export function ModerationPanel() {
  const query = useModeration(true);
  const records = query.data ?? [];
  return (
    <section aria-labelledby="moderation-heading" className="flex flex-col gap-3 border-t pt-4">
      <h2 id="moderation-heading" className="text-14 font-semibold">
        Active moderation
      </h2>
      {query.isError && <p className="text-14 text-danger-primary">The list did not load.</p>}
      {!query.isError && records.length === 0 && <p className="text-14 text-secondary">Nobody is muted or removed.</p>}
      {records.length > 0 && (
        <ul className="flex flex-col gap-3">
          {records.map((record) => (
            <RecordRow key={record.id} record={record} />
          ))}
        </ul>
      )}
    </section>
  );
}
