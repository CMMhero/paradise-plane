import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { useEmbedded } from "../lobby/apps/embedded";
import { SettingsCard } from "./settings-card";
import { TimerCard } from "./timer-card";
import { TodayCard } from "./today-card";
import { useOpenItems } from "../common/use-open-items";
import { UnconfirmedPrompt } from "./unconfirmed-prompt";
import { useCountdown, useFocus, useHeartbeat } from "./use-focus";

export function FocusPage() {
  const { seconds, me } = useCountdown();
  const items = useOpenItems();
  const query = useFocus();
  const embedded = useEmbedded();
  useHeartbeat(me?.timer?.phase === "focus" && me.timer.status === "running");

  return (
    <section className="flex flex-col gap-4">
      {!me ? (
        query.isError ? (
          <div className="flex items-center gap-3">
            <p className="text-13 text-secondary">The timer did not load.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="text-13 text-secondary" role="status">
            Loading…
          </p>
        )
      ) : (
        <>
          <UnconfirmedPrompt blocks={me.unconfirmed} />
          <div className={cn("grid gap-4", !embedded && "lg:grid-cols-[minmax(0,1fr)_22rem]")}>
            <TimerCard me={me} seconds={seconds} items={items.data} />
            <div className="flex flex-col gap-4">
              <TodayCard today={me.today} />
              <SettingsCard key={`${me.settings.focus_min}-${me.settings.break_min}`} settings={me.settings} />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
