import { TabbedPage, type PageTab } from "../../components/ui/tabbed-page";
import { FocusPage } from "../../features/focus";
import { hostBody, useHostWidgets } from "../../host-widgets";

/** Focus: the timer, and the host's (Space's) Stickies next to it when the host gives them. */
export function FocusArea() {
  const stickies = useHostWidgets()["host:my_stickies"];
  const tabs: PageTab[] = [{ key: "timer", label: "Timer", feature: "focus", content: <FocusPage /> }];
  if (stickies)
    tabs.push({
      key: "stickies",
      label: stickies.label,
      feature: "focus",
      content: (
        <section aria-label={stickies.label} className="flex flex-col gap-3">
          {stickies.actions && <div className="flex justify-end gap-2">{stickies.actions}</div>}
          {hostBody(stickies, { w: 4, h: 4 })}
        </section>
      ),
    });
  return <TabbedPage title="Focus" tabs={tabs} />;
}
