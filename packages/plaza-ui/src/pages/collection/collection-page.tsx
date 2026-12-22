import type { CollectionMe, PutEquip } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useMe } from "../../hooks/use-me";
import { COLLECTION_ME_KEY, CollectionApiError, putEquip, useCollectionMe } from "../../lib/collection-api";
import { WrappedEntryCard } from "../wrapped/wrapped-entry-card";
import { AchievementsSection, BadgesSection, SeasonRewardsSection } from "./achievements-section";
import { CardsTab } from "./cards-tab";
import { CollectionProvider } from "./collection-context";
import { ShowcaseStrip } from "./showcase-strip";
import { InlineError, LookSection, StyleSection } from "./collection-items";
import { ALL_FILTER_KEYS } from "./filter-state";
import { FilteredItems } from "./item-filters";
import { achievementMeta, viewItemMeta } from "./item-filter";
import { achievementHeld, PROGRESS_SECTIONS, percent, type StyleKind, type ViewItem } from "./collection-model";
import { ProgressRing } from "./progress-ring";
import { STYLE_TITLE } from "./style-labels";

const TABS = [
  { key: "cards", label: "Cards" },
  { key: "cosmetics", label: "Cosmetics" },
  { key: "borders", label: "Borders" },
  { key: "profile", label: "Profile" },
  { key: "achievements", label: "Achievements" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const PROFILE_KINDS = ["name_style", "card_style", "background"] as const;
/** A profile style with its kind as the filter category (the kind chips). */
const profileMeta = (row: { kind: StyleKind; item: ViewItem }) => ({ ...viewItemMeta(row.item), category: row.kind });

/** The server's message for a refused pick, or a plain fallback. */
export function equipErrorMessage(error: unknown): string {
  if (error instanceof CollectionApiError) {
    const message = (error.body as { message?: unknown } | null)?.message;
    if (typeof message === "string" && message) return message;
    if (error.code === "locked") return "That one is still locked.";
  }
  return "Could not change that. Try again.";
}

/** Collection: everything the person collects, in one place. */
export function CollectionPage() {
  const me = useMe();
  const collection = useCollectionMe();
  return (
    <div className="flex flex-col gap-4">
      {collection.isPending && <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />}
      {collection.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your collection.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void collection.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {collection.data && <CollectionHub data={collection.data} name={me.data?.name ?? "You"} />}
    </div>
  );
}

/** The hub itself, from loaded data (so it can be rendered without the network). */
export function CollectionHub({ data, name }: { data: CollectionMe; name: string }) {
  const queries = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: TabKey = TABS.find((entry) => entry.key === requested)?.key ?? "cards";
  const [equipError, setEquipError] = useState<string | null>(null);

  const sections = {
    border: data.border,
    name_style: data.name_style,
    card_style: data.card_style,
    background: data.background,
  } as const;
  const cosmetics = data.cosmetics;
  const wearing = data.equipped;
  const progress = data.progress;
  const completion = data.completion;
  const ownedAll = PROGRESS_SECTIONS.reduce((sum, key) => sum + (progress[key]?.owned ?? 0), 0);
  const totalAll = PROGRESS_SECTIONS.reduce((sum, key) => sum + (progress[key]?.total ?? 0), 0);

  const write = useMutation({
    mutationFn: (pick: PutEquip) => putEquip(pick),
    onSuccess: () => queries.invalidateQueries({ queryKey: COLLECTION_ME_KEY }),
    onError: (error) => setEquipError(equipErrorMessage(error)),
  });
  const onEquip = (kind: StyleKind, id: string) => {
    setEquipError(null);
    write.mutate({ [kind]: id });
  };

  const selectTab = (key: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (key === "cards") next.delete("tab");
        else next.set("tab", key);
        // Filters belong to a tab: the next one starts from its own stored choice, not this tab's query.
        for (const filterKey of ALL_FILTER_KEYS) next.delete(filterKey);
        return next;
      },
      { replace: false },
    );

  const styleSection = (kind: StyleKind, shown?: readonly ViewItem[]) => (
    <StyleSection
      key={kind}
      kind={kind}
      heading={STYLE_TITLE[kind]}
      items={shown ?? sections[kind]}
      all={sections[kind]}
    />
  );
  const profileRows = PROFILE_KINDS.flatMap((kind) => sections[kind].map((item) => ({ kind, item })));
  const achievementMetaOf = achievementMeta(achievementHeld);
  const tabCount = (keys: readonly (keyof typeof progress)[]) =>
    keys.reduce((sum, key) => sum + (progress[key]?.owned ?? 0), 0) +
    "/" +
    keys.reduce((sum, key) => sum + (progress[key]?.total ?? 0), 0);

  return (
    <CollectionProvider name={name} wearing={wearing} onEquip={onEquip} equipPending={write.isPending}>
      <div className="flex flex-col gap-4" data-testid="collection-hub">
        <PageHeader
          title="Collection"
          subtitle="Everything you collect in Plaza: cards, looks, borders, styles and achievements."
          actions={
            <div className="flex items-center gap-3 pr-2" data-testid="overall">
              <ProgressRing value={completion} size={48} label={`${ownedAll} of ${totalAll} collected`} />
              <span className="flex flex-col text-12 leading-tight text-secondary">
                <b className="text-14 text-primary">{percent(completion)}</b>
                complete
              </span>
            </div>
          }
        />
        <WrappedEntryCard />
        <ShowcaseStrip />
        <Tabs value={tab} onValueChange={selectTab}>
          {/* The section menu: one scrolling row of 48px tabs (label over count on a phone), stuck under the
            top of the page while the lists scroll. The row scrolls, never the page. */}
          <div className="sticky top-0 z-20 -mx-4 bg-canvas/95 px-4 py-1 backdrop-blur sm:mx-0 sm:px-0">
            <TabsList
              aria-label="Collection"
              className="w-full snap-x snap-proximity justify-start overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {TABS.map((entry) => (
                <TabsTrigger
                  key={entry.key}
                  value={entry.key}
                  className="h-12 min-w-[5.5rem] flex-none snap-start flex-col gap-0 px-3 sm:h-10 sm:min-w-0 sm:flex-row sm:gap-1.5"
                >
                  {entry.label}
                  <span className="text-12 text-secondary tabular-nums" data-testid={`count-${entry.key}`}>
                    {entry.key === "cards"
                      ? tabCount(["cards"])
                      : entry.key === "cosmetics"
                        ? tabCount(["cosmetics"])
                        : entry.key === "borders"
                          ? tabCount(["border"])
                          : entry.key === "profile"
                            ? tabCount(["name_style", "card_style", "background"])
                            : tabCount(["achievements"])}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="cards">
            <CardsTab packsByKind={data.cards.packs_by_kind} />
          </TabsContent>
          <TabsContent value="cosmetics">
            <FilteredItems
              section="cosmetics"
              label="Lobby look"
              what="lobby look parts"
              items={cosmetics}
              metaOf={viewItemMeta}
              categoryLabel="Part"
            >
              {(shown) => <LookSection items={shown} all={cosmetics} />}
            </FilteredItems>
          </TabsContent>
          <TabsContent value="borders">
            <FilteredItems
              section="borders"
              label="Borders"
              what="borders"
              items={sections.border}
              metaOf={viewItemMeta}
            >
              {(shown) => styleSection("border", shown)}
            </FilteredItems>
            <InlineError message={equipError} />
          </TabsContent>
          <TabsContent value="profile">
            <BadgesSection badges={data.badges} achievements={data.achievements} />
            <FilteredItems
              section="profile"
              label="Profile styles"
              what="styles"
              items={profileRows}
              metaOf={profileMeta}
            >
              {(shown) =>
                PROFILE_KINDS.map((kind) => {
                  const part = shown.filter((row) => row.kind === kind).map((row) => row.item);
                  // While a filter narrows the list, a style kind with nothing left is not shown as an empty block.
                  return part.length === 0 && shown.length < profileRows.length ? null : styleSection(kind, part);
                })
              }
            </FilteredItems>
            <InlineError message={equipError} />
            <SeasonRewardsSection rewards={data.season_rewards} />
          </TabsContent>
          <TabsContent value="achievements">
            <FilteredItems
              section="achievements"
              label="Achievements"
              what="achievements"
              items={data.achievements}
              metaOf={achievementMetaOf}
              tiers
              categoryLabel="Group"
            >
              {(shown) => <AchievementsSection achievements={shown} all={data.achievements} />}
            </FilteredItems>
          </TabsContent>
        </Tabs>
      </div>
    </CollectionProvider>
  );
}
