import type { ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Card, Section } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import { useEmbedded } from "../lobby/apps/embedded";
import { useOpenItems } from "../common/use-open-items";
import { AlertSettingsCard } from "./alert-settings";
import { useFocusAlerts } from "./alerts";
import { CustomPresetCard, PresetPicker } from "./preset-picker";
import { TimerCard } from "./timer-card";
import { TodayCard } from "./today-card";
import { UnconfirmedPrompt } from "./unconfirmed-prompt";
import { useCountdown, useFocus, useHeartbeat } from "./use-focus";

/**
 * The timer page. `aside` (the host's Stickies) sits next to the timer on a wide screen and under
 * it on a phone, both on screen at once (also while the timer loads or fails); without it, Today
 * takes that place. Presets, your own lengths and (with an aside) Today follow below.
 */
export function FocusPage({ aside }: { aside?: ReactNode }) {
  const { seconds, me } = useCountdown();
  useFocusAlerts();
  const items = useOpenItems();
  const query = useFocus();
  const embedded = useEmbedded();
  useHeartbeat(me?.timer?.phase === "focus" && me.timer.status === "running");

  const status = query.isError ? (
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
  );
  const settingsKey = me
    ? `${me.settings.focus_min}-${me.settings.break_min}-${me.settings.long_break_min}-${me.settings.rounds}`
    : "";
  return (
    <section className="flex flex-col gap-4">
      {me && <UnconfirmedPrompt blocks={me.unconfirmed} />}
      <div
        className={cn(
          "grid gap-4",
          !embedded && (aside ? "@4xl/page:grid-cols-2" : "@4xl/page:grid-cols-[minmax(0,1fr)_22rem]"),
        )}
      >
        {me ? <TimerCard me={me} seconds={seconds} items={items.data} /> : <Card className="self-start">{status}</Card>}
        {aside ?? (me && <TodayCard today={me.today} />)}
      </div>
      {me && (
        <>
          <Section title="Presets">
            <PresetPicker settings={me.settings} sub={me.sub} />
          </Section>
          <div className={cn("grid gap-4", !embedded && aside && "@4xl/page:grid-cols-2")}>
            <CustomPresetCard key={settingsKey} settings={me.settings} sub={me.sub} />
            {aside && <TodayCard today={me.today} />}
            <AlertSettingsCard />
          </div>
        </>
      )}
    </section>
  );
}
