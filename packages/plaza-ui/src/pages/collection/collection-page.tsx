import type { CollectionMe, PutEquip } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { Tabs as TabsPrimitive } from "radix-ui";
import { useMe } from "../../hooks/use-me";
import { useCardsMe } from "../../lib/cards-api";
import { COLLECTION_ME_KEY, CollectionApiError, putEquip, useCollectionMe } from "../../lib/collection-api";
import { WrappedEntryCard } from "../wrapped/wrapped-entry-card";
import { BOOK_TABS, tabCount, tabFromParam } from "./book-pages";
import { AwardsBook, CharacterBook, ProfileBook } from "./book-sections";
import { CardsTab } from "./cards-tab";
import { CollectionProvider } from "./collection-context";
import { ALL_FILTER_KEYS } from "./filter-state";
import { useNarrow } from "./flip-book";
import { PROGRESS_SECTIONS, percent, type StyleKind } from "./collection-model";
import { ProgressRing } from "./progress-ring";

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
      {collection.data && (
        <CollectionHub data={collection.data} name={me.data?.display_name || me.data?.name || "You"} />
      )}
    </div>
  );
}

/** The hub itself, from loaded data (so it can be rendered without the network). */
export function CollectionHub({ data, name }: { data: CollectionMe; name: string }) {
  const queries = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = tabFromParam(requested);
  const narrow = useNarrow();
  // The book's cover is the card book's cover, so every bookmark opens the same binder.
  const cover = useCardsMe().data?.cover ?? "bara";
  const [equipError, setEquipError] = useState<string | null>(null);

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
        <Tabs value={tab} onValueChange={selectTab} orientation={narrow ? "horizontal" : "vertical"} className="block">
          {/* One book: the bookmarks stick out of its right edge (along its top on a phone); each panel lays its
              tools over the book and its pages inside it (the panel is display: contents in the frame's grid). */}
          <div className="cb-frame tcg-root" data-cover={cover} data-testid="collection-book">
            <TabsPrimitive.List aria-label="Collection" className="cb-marks">
              {BOOK_TABS.map((entry) => (
                <TabsPrimitive.Trigger key={entry.key} value={entry.key} className="cb-mark" data-mark={entry.key}>
                  {entry.label}
                  <small data-testid={`count-${entry.key}`}>{tabCount(progress, entry.key)}</small>
                </TabsPrimitive.Trigger>
              ))}
            </TabsPrimitive.List>
            <TabsContent value="cards" className="contents">
              <CardsTab packsByKind={data.cards.packs_by_kind} />
            </TabsContent>
            <TabsContent value="awards" className="contents">
              <AwardsBook data={data} />
            </TabsContent>
            <TabsContent value="profile" className="contents">
              <ProfileBook data={data} equipError={equipError} />
            </TabsContent>
            <TabsContent value="character" className="contents">
              <CharacterBook items={data.cosmetics} />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </CollectionProvider>
  );
}
