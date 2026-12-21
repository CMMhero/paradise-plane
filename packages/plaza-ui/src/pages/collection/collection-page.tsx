import {
  makeCatalog,
  PACK_SPECS,
  rollPackOf,
  type CollectionMe,
  type EquippedStyles,
  type PackKind,
  type PutEquip,
} from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { SERIES_1 } from "../../components/cards/catalog";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { Switch } from "../../components/ui/switch";
import { Label } from "../../components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useMe } from "../../hooks/use-me";
import { COLLECTION_ME_KEY, CollectionApiError, putEquip, useCollectionMe } from "../../lib/collection-api";
import { realContext, simStore, useCollectionSim } from "../../lib/collection-sim";
import { WrappedEntryCard } from "../wrapped/wrapped-entry-card";
import { AdminCatalog } from "./admin-catalog";
import { AchievementsSection, BadgesSection, SeasonRewardsSection } from "./achievements-section";
import { CardsTab } from "./cards-tab";
import { InlineError, LookSection, StyleSection } from "./collection-items";
import { ALL_FILTER_KEYS } from "./filter-state";
import { FilteredItems } from "./item-filters";
import { achievementMeta, viewItemMeta } from "./item-filter";
import {
  achievementHeld,
  countOwned,
  overallCompletion,
  PROGRESS_SECTIONS,
  percent,
  resolveItems,
  type StyleKind,
  type ViewItem,
} from "./collection-model";
import { GrantPacks } from "./grant-packs";
import { localPulls, PackStage } from "./pack-opening";
import { ProgressRing } from "./progress-ring";
import { SimBanner, SimPanel } from "./sim-panel";
import { STYLE_TITLE } from "./style-labels";
import { StylePreview } from "./style-preview";

const TABS = [
  { key: "cards", label: "Cards" },
  { key: "cosmetics", label: "Cosmetics" },
  { key: "borders", label: "Borders" },
  { key: "profile", label: "Profile" },
  { key: "achievements", label: "Achievements" },
] as const;
type TabKey = (typeof TABS)[number]["key"] | "catalog";
/** Admins get one more tab: every collectible with its owners (God Mode catalog). */
const CATALOG_TAB = { key: "catalog", label: "Admin catalog" } as const;

const PROFILE_KINDS = ["name_style", "card_style", "background"] as const;
/** A profile style with its kind as the filter category (the kind chips). */
const profileMeta = (row: { kind: StyleKind; item: ViewItem }) => ({ ...viewItemMeta(row.item), category: row.kind });

/**
 * One equip pick. In the simulation it only updates the simulation's own state (no network at all);
 * for real it writes through `write`. Returns whether a write was made.
 */
export async function equipPick(options: {
  simulated: boolean;
  pick: PutEquip;
  write: (pick: PutEquip) => Promise<unknown>;
  simulate: (pick: PutEquip) => void;
}): Promise<boolean> {
  if (options.simulated) {
    options.simulate(options.pick);
    return false;
  }
  await options.write(options.pick);
  return true;
}

/** The server's message for a refused pick, or a plain fallback. */
export function equipErrorMessage(error: unknown): string {
  if (error instanceof CollectionApiError) {
    const message = (error.body as { message?: unknown } | null)?.message;
    if (typeof message === "string" && message) return message;
    if (error.code === "locked") return "That one is still locked.";
  }
  return "Could not change that. Try again.";
}

/** Collection: everything the person collects, in one place. Admins also get the simulation and pack grants. */
export function CollectionPage() {
  const me = useMe();
  const collection = useCollectionMe();
  const isAdmin = me.data?.role === "admin";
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
      {collection.data && <CollectionHub data={collection.data} name={me.data?.name ?? "You"} isAdmin={isAdmin} />}
    </div>
  );
}

/** The hub itself, from loaded data (so it can be rendered without the network). */
export function CollectionHub({ data, name, isAdmin }: { data: CollectionMe; name: string; isAdmin: boolean }) {
  const queries = useQueryClient();
  const sim = useCollectionSim();
  const simulated = isAdmin && sim.active;
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tabs = isAdmin ? [...TABS, CATALOG_TAB] : TABS;
  const tab: TabKey = tabs.find((entry) => entry.key === requested)?.key ?? "cards";
  const [equipError, setEquipError] = useState<string | null>(null);
  const [simPack, setSimPack] = useState<{ id: string; kind: PackKind; pulls: ReturnType<typeof localPulls> } | null>(
    null,
  );

  const real = realContext(data);
  const open = (rules: Parameters<typeof sim.open>[0]) => (simulated ? sim.open(rules, real) : false);
  const wearing: EquippedStyles = simulated ? sim.wearing(data.equipped) : data.equipped;

  const sections = {
    border: resolveItems(data.border, { simulated, isOpen: open, wornId: wearing.border }),
    name_style: resolveItems(data.name_style, { simulated, isOpen: open, wornId: wearing.name_style }),
    card_style: resolveItems(data.card_style, { simulated, isOpen: open, wornId: wearing.card_style }),
    background: resolveItems(data.background, { simulated, isOpen: open, wornId: wearing.background }),
  } as const;
  const cosmetics = resolveItems(data.cosmetics, { simulated, isOpen: open });

  const progress = simulated
    ? {
        ...data.progress,
        cosmetics: countOwned(cosmetics),
        border: countOwned(sections.border),
        name_style: countOwned(sections.name_style),
        card_style: countOwned(sections.card_style),
        background: countOwned(sections.background),
        achievements: {
          owned: data.achievements.filter(
            (a) => a.tiers.some((t) => t.awarded_at !== null) || sim.unlockAll || sim.badges.includes(a.code),
          ).length,
          total: data.achievements.length,
        },
      }
    : data.progress;
  const completion = simulated ? overallCompletion(progress) : data.completion;
  const ownedAll = PROGRESS_SECTIONS.reduce((sum, key) => sum + (progress[key]?.owned ?? 0), 0);
  const totalAll = PROGRESS_SECTIONS.reduce((sum, key) => sum + (progress[key]?.total ?? 0), 0);

  const write = useMutation({
    mutationFn: (pick: PutEquip) => putEquip(pick),
    onSuccess: () => queries.invalidateQueries({ queryKey: COLLECTION_ME_KEY }),
    onError: (error) => setEquipError(equipErrorMessage(error)),
  });
  const onEquip = (kind: StyleKind, id: string) => {
    setEquipError(null);
    void equipPick({
      simulated,
      pick: { [kind]: id },
      write: (pick) => write.mutateAsync(pick),
      simulate: (pick) => simStore.equip(pick),
    }).catch(() => undefined);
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

  const rollSimPack = (kind: PackKind) =>
    setSimPack({
      id: `sim-${Date.now()}`,
      kind,
      pulls: localPulls(rollPackOf(kind, Math.random, makeCatalog(SERIES_1))),
    });

  const styleSection = (kind: StyleKind, shown?: readonly ViewItem[]) => (
    <StyleSection
      key={kind}
      kind={kind}
      heading={STYLE_TITLE[kind]}
      items={shown ?? sections[kind]}
      all={sections[kind]}
      wearing={wearing}
      name={name}
      onEquip={onEquip}
      pending={write.isPending}
    />
  );
  const profileRows = PROFILE_KINDS.flatMap((kind) => sections[kind].map((item) => ({ kind, item })));
  const achievementMetaOf = achievementMeta((a) => achievementHeld(a, sim));
  const tabCount = (keys: readonly (keyof typeof progress)[]) =>
    keys.reduce((sum, key) => sum + (progress[key]?.owned ?? 0), 0) +
    "/" +
    keys.reduce((sum, key) => sum + (progress[key]?.total ?? 0), 0);

  return (
    <div className="flex flex-col gap-4" data-testid="collection-hub">
      <PageHeader
        title="Collection"
        subtitle="Everything you collect in Plaza: cards, looks, borders, styles and achievements."
        actions={
          <>
            <div className="flex items-center gap-3 pr-2" data-testid="overall">
              <ProgressRing value={completion} size={48} label={`${ownedAll} of ${totalAll} collected`} />
              <span className="flex flex-col text-12 leading-tight text-secondary">
                <b className="text-14 text-primary">{percent(completion)}</b>
                complete
              </span>
            </div>
            {isAdmin && (
              <div className="flex items-center gap-2">
                <Switch
                  id="sim-switch"
                  checked={sim.active}
                  onCheckedChange={(checked) => {
                    simStore.setActive(checked);
                    if (!checked) setSimPack(null);
                  }}
                />
                <Label htmlFor="sim-switch">Simulation</Label>
              </div>
            )}
          </>
        }
      />
      {!simulated && <WrappedEntryCard />}
      {simulated && <SimBanner />}
      {simulated && (
        <SimPanel
          realLevel={data.context.level}
          realCards={data.context.cards_owned}
          achievements={data.achievements}
          onOpenPack={rollSimPack}
        />
      )}
      {simulated && simPack && (
        <div className="tcg-root flex flex-col gap-3" data-testid="sim-pack" data-kind={simPack.kind}>
          <PackStage
            key={simPack.id}
            packId={simPack.id}
            kind={simPack.kind}
            note="Simulated"
            local={simPack.pulls}
            onFinished={() => undefined}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => rollSimPack(simPack.kind)}>Open another {PACK_SPECS[simPack.kind].label}</Button>
            <Button variant="outline" onClick={() => setSimPack(null)}>
              Close
            </Button>
          </div>
        </div>
      )}
      {isAdmin && !sim.active && <GrantPacks />}
      {simulated && <StylePreview name={name} wearing={wearing} />}
      <Tabs value={tab} onValueChange={selectTab}>
        <TabsList aria-label="Collection" className="justify-start">
          {tabs.map((entry) => (
            <TabsTrigger key={entry.key} value={entry.key}>
              {entry.label}
              <span className="ml-1.5 text-12 text-secondary tabular-nums" data-testid={`count-${entry.key}`}>
                {entry.key === "cards"
                  ? tabCount(["cards"])
                  : entry.key === "cosmetics"
                    ? tabCount(["cosmetics"])
                    : entry.key === "borders"
                      ? tabCount(["border"])
                      : entry.key === "profile"
                        ? tabCount(["name_style", "card_style", "background"])
                        : entry.key === "catalog"
                          ? ""
                          : tabCount(["achievements"])}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="cards">
          <CardsTab packsByKind={data.cards.packs_by_kind} simulated={simulated && sim.unlockAll} />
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
          <FilteredItems section="borders" label="Borders" what="borders" items={sections.border} metaOf={viewItemMeta}>
            {(shown) => styleSection("border", shown)}
          </FilteredItems>
          <InlineError message={equipError} />
        </TabsContent>
        <TabsContent value="profile">
          <BadgesSection badges={data.badges} />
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
            {(shown) => <AchievementsSection achievements={shown} all={data.achievements} sim={sim} />}
          </FilteredItems>
        </TabsContent>
        {isAdmin && (
          <TabsContent value="catalog">
            <AdminCatalog />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
