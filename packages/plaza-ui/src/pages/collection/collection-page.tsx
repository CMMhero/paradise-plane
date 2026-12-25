import type { CollectionMe, PutEquip } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { IdCard, Layers, Shirt, Trophy, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { Hint } from "../../components/ui/tooltip";
import { Tabs as TabsPrimitive } from "radix-ui";
import { useMe } from "../../hooks/use-me";
import { useEmbedded } from "../../features/lobby/apps/embedded";
import { scrollToTopOf } from "../../lib/scroll-to-top-of";
import { useCardsMe } from "../../lib/cards-api";
import { COLLECTION_ME_KEY, CollectionApiError, putEquip, useCollectionMe } from "../../lib/collection-api";
import { BOOK_TABS, tabCount, tabFromParam, tabName, type BookTab } from "./book-pages";
import { AwardsBook, CharacterBook, ProfileBook } from "./book-sections";
import { CardsTab } from "./cards-tab";
import { OwnShowcase } from "./showcase-strip";
import { CollectionProvider } from "./collection-context";
import { CoverButton } from "./cover-picker";
import { ALL_FILTER_KEYS } from "./filter-state";
import { BookModeContext, useMeasuredBookMode } from "./book-mode";
import { BookPagerExtra } from "./flip-book";
import { howFor } from "./item-how";
import { PacksRow } from "./packs-row";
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

/** Each bookmark's icon; its name and count are the tab's aria-label and tooltip. */
const MARK_ICON: Record<BookTab, LucideIcon> = { cards: Layers, awards: Trophy, profile: IdCard, character: Shirt };

/** Collection: everything the person collects, in one place. */
export function CollectionPage() {
  const me = useMe();
  const collection = useCollectionMe();
  return (
    <div className="flex flex-col gap-4">
      {collection.isPending && <HubSkeleton />}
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

/**
 * The hub while it loads: the header, the packs row and the book drawn at their real heights (the book from the same
 * `--cb-book-h` the real one uses), so nothing jumps when the data lands.
 */
function HubSkeleton() {
  return (
    <div className="cb-hub flex flex-col gap-4" aria-busy="true" aria-label="Loading" data-testid="collection-skeleton">
      <PageHeader
        title="Collection"
        subtitle="Everything you collect in Plaza: cards, looks, borders, styles and achievements."
      />
      <div className="cb-packs">
        <Skeleton className="min-h-28 rounded-xl bg-layer-1" />
        <Skeleton className="min-h-28 rounded-xl bg-layer-1" />
      </div>
      <div className="cb-frame">
        <div className="cb-tools">
          <Skeleton className="h-11 rounded-lg bg-layer-1 sm:h-9" />
        </div>
        <Skeleton className="cb-book-ghost bg-layer-1" />
      </div>
    </div>
  );
}

/** The hub itself, from loaded data (so it can be rendered without the network). */
export function CollectionHub({ data, name }: { data: CollectionMe; name: string }) {
  const queries = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = tabFromParam(requested);
  // The hub's own width picks one page or a spread (the lobby panel is narrow on a wide screen), in step with the
  // `cb-hub` container queries in flip-book.css.
  const hubRef = useRef<HTMLDivElement>(null);
  const mode = useMeasuredBookMode(hubRef);
  const narrow = mode === "single";
  // In the lobby's panel a thing that opens one bookmark (the trophy shelf) goes to the book, past the packs.
  const embedded = useEmbedded() !== null;
  const bookRef = useRef<HTMLDivElement>(null);
  const [toBook] = useState(embedded && requested !== null);
  useEffect(() => {
    if (toBook) scrollToTopOf(bookRef.current);
  }, [toBook]);
  // The book's cover is the card book's cover, so every bookmark opens the same binder.
  const cardsMe = useCardsMe().data;
  const cover = cardsMe?.cover ?? "bara";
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
  const { mutate } = write;
  const onEquip = useCallback(
    (kind: StyleKind, id: string) => {
      setEquipError(null);
      mutate({ [kind]: id });
    },
    [mutate],
  );
  const how = useMemo(() => howFor(data), [data]);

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
    <CollectionProvider name={name} wearing={wearing} onEquip={onEquip} equipPending={write.isPending} how={how}>
      <BookModeContext.Provider value={mode}>
        <div ref={hubRef} className="cb-hub flex flex-col gap-4" data-testid="collection-hub" data-mode={mode}>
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
          <PacksRow packsByKind={data.cards.packs_by_kind} />
          <OwnShowcase name={name} />
          <BookPagerExtra.Provider value={cardsMe ? <CoverButton me={cardsMe} /> : null}>
            <Tabs
              value={tab}
              onValueChange={selectTab}
              orientation={narrow ? "horizontal" : "vertical"}
              className="block"
            >
              {/* One book: the bookmarks stick out of its right edge (along its top on a phone); each panel lays its
              tools over the book and its pages inside it (the panel is display: contents in the frame's grid). */}
              <div ref={bookRef} className="cb-frame tcg-root" data-cover={cover} data-testid="collection-book">
                <TabsPrimitive.List aria-label="Collection" className="cb-marks">
                  {BOOK_TABS.map((entry) => {
                    const Icon = MARK_ICON[entry.key];
                    return (
                      <Hint
                        key={entry.key}
                        label={`${entry.label} · ${tabCount(progress, entry.key)}`}
                        side={narrow ? "top" : "right"}
                      >
                        <TabsPrimitive.Trigger
                          value={entry.key}
                          className="cb-mark"
                          data-mark={entry.key}
                          aria-label={tabName(progress, entry.key)}
                        >
                          <Icon className="cb-mark-icon" aria-hidden />
                          <small className="sr-only" data-testid={`count-${entry.key}`}>
                            {tabCount(progress, entry.key)}
                          </small>
                        </TabsPrimitive.Trigger>
                      </Hint>
                    );
                  })}
                </TabsPrimitive.List>
                <TabsContent value="cards" className="contents">
                  <CardsTab />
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
          </BookPagerExtra.Provider>
        </div>
      </BookModeContext.Provider>
    </CollectionProvider>
  );
}
