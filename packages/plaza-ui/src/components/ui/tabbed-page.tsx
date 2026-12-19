import type { PlazaFeature } from "@plaza/contracts";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useEmbedded } from "../../features/lobby/apps/embedded";
import { useFeatures } from "../../hooks/use-features";
import { NotFoundPage } from "../../pages/not-found-page";
import { PageHeader } from "./page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

export type PageTab = {
  /** Value of `?tab=`. The first tab of a page is its default and keeps a clean URL. */
  key: string;
  label: string;
  /** The admin switch behind this tab. */
  feature: PlazaFeature;
  content: ReactNode;
};

/**
 * One page with several bodies. The tab is kept in the URL (`?tab=leaderboard`), so a reload, a
 * link and the back button all land on the same tab. Tabs whose feature is off are left out; an
 * unknown or switched-off `?tab=` falls back to the first tab that is on. The strip scrolls
 * sideways on a narrow screen instead of wrapping.
 */
export function TabbedPage({ tabs, title }: { tabs: readonly PageTab[]; title: string }) {
  const features = useFeatures();
  const embedded = useEmbedded();
  const [params, setParams] = useSearchParams();
  const visible = tabs.filter((tab) => features.isOn(tab.feature));
  const first = visible[0];
  if (!first) return <NotFoundPage />;
  const active = visible.find((tab) => tab.key === params.get("tab")) ?? first;

  const select = (key: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (key === first.key) next.delete("tab");
        else next.set("tab", key);
        return next;
      },
      { replace: false },
    );

  return (
    <div className="flex flex-col gap-4">
      {!embedded && <PageHeader title={title} />}
      <Tabs value={active.key} onValueChange={select}>
        {visible.length > 1 && (
          <TabsList aria-label={title} className="justify-start">
            {visible.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        <TabsContent value={active.key}>{active.content}</TabsContent>
      </Tabs>
    </div>
  );
}
