import { Timer } from "lucide-react";
import { Button } from "../../components/ui/button";
import { SettingsCard } from "./settings-card";
import { SoundMixer } from "./sound-mixer";
import { TimerCard } from "./timer-card";
import { TodayCard } from "./today-card";
import { useOpenItems } from "../common/use-open-items";
import { UnconfirmedPrompt } from "./unconfirmed-prompt";
import { useCountdown, useFocus, useHeartbeat } from "./use-focus";

export function FocusPage() {
  const { seconds, me } = useCountdown();
  const items = useOpenItems();
  const query = useFocus();
  useHeartbeat(me?.timer?.phase === "focus" && me.timer.status === "running");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <Timer className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Focus</h1>
          <p className="text-secondary">One block at a time. The minutes go to your Space work item.</p>
        </div>
      </header>
      {!me ? (
        query.isError ? (
          <div className="flex items-center gap-3">
            <p className="text-14 text-secondary">The timer did not load.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="text-14 text-secondary" role="status">
            Loading your timer…
          </p>
        )
      ) : (
        <>
          <UnconfirmedPrompt blocks={me.unconfirmed} />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <TimerCard me={me} seconds={seconds} items={items.data} />
            <div className="flex flex-col gap-6">
              <TodayCard today={me.today} />
              <SoundMixer sub={me.sub} />
              <SettingsCard key={`${me.settings.focus_min}-${me.settings.break_min}`} settings={me.settings} />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
