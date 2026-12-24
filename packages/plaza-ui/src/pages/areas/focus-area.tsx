import { PageHeader } from "../../components/ui/page-header";
import { FocusPage } from "../../features/focus";
import { useEmbedded } from "../../features/lobby/apps/embedded";
import { hostBody, useHostWidgets } from "../../host-widgets";
import { Gate } from "../../route-guards";

/**
 * Focus: the timer, and the host's (Space's) Stickies on the same page when the host gives them,
 * beside the timer on a wide screen and under it on a phone.
 */
export function FocusArea() {
  const stickies = useHostWidgets()["host:my_stickies"];
  const embedded = useEmbedded();
  return (
    <Gate feature="focus">
      <div className="flex flex-col gap-4">
        {!embedded && <PageHeader title="Focus" />}
        <FocusPage
          aside={
            stickies && (
              <section
                aria-label={stickies.label}
                className="flex min-w-0 flex-col gap-3 rounded-xl bg-layer-1 p-4 @xl/page:p-5"
              >
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <h2 className="text-14 font-semibold">{stickies.label}</h2>
                  {stickies.actions && <div className="flex gap-2">{stickies.actions}</div>}
                </div>
                {hostBody(stickies, { w: 4, h: 4 })}
              </section>
            )
          }
        />
      </div>
    </Gate>
  );
}
