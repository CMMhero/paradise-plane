import type { CollectionMe, EquippedStyles, PutEquip, WornStyles } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useOwnStyles } from "../../../components/cosmetics";
import { COLLECTION_ME_KEY, CollectionApiError, putEquip, useCollectionMe } from "../../../lib/collection-api";
import type { ViewItem } from "../../../pages/collection/collection-model";
import { profileErrorText } from "../profiles-api";
import { partItems, withWorn, type StylePart } from "./style-items";

const STYLES_KEY = ["collection", "styles"] as const;
const EQUIP_KEY = ["collection", "equip"] as const;

type Pick = { part: StylePart; id: string };
type Change = Pick & { from: string };

function refusal(error: unknown): string {
  if (!(error instanceof CollectionApiError)) return profileErrorText(null);
  const message = (error.body as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : profileErrorText(error.code);
}

/**
 * Changing what you wear, from your profile. `shown` is what the profile draws: what you wear, with the option under
 * the pointer or the focus laid over it. That preview lives only here; nothing is sent until `choose`. A choice shows
 * at once everywhere the styles are read from (`["collection", "styles"]`: headers, lists, the lobby) and is taken
 * back if the server refuses it. Requests go one after the other, because the server writes the whole outfit.
 */
export function useStyleEditor(sub: string | null | undefined) {
  const client = useQueryClient();
  const worn = useOwnStyles(sub);
  const [part, setPart] = useState<StylePart | null>(null);
  const [hovered, setHovered] = useState<Pick | null>(null);
  /** A locked option that was picked: it stays on, so touch can look at it too. */
  const [held, setHeld] = useState<Pick | null>(null);
  /** Waiting for a second yes: what is worn now was kept from before and cannot be put back on. */
  const [asking, setAsking] = useState<Pick | null>(null);
  const [done, setDone] = useState<{ part: StylePart; name: string; undo: Pick | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paint = ({ part: kind, id }: Pick) => {
    client.setQueriesData<Record<string, WornStyles>>({ queryKey: STYLES_KEY }, (people) =>
      people && sub && people[sub] ? { ...people, [sub]: { ...people[sub], [kind]: id } } : undefined,
    );
    client.setQueryData<CollectionMe>(COLLECTION_ME_KEY, (me) => me && withWorn(me, kind, id));
  };
  const equip = useMutation({
    mutationKey: EQUIP_KEY,
    scope: { id: "collection-equip" },
    mutationFn: ({ part: kind, id }: Change) => putEquip({ [kind]: id } as PutEquip),
    onError: (err, change) => {
      const now = client
        .getQueriesData<Record<string, WornStyles>>({ queryKey: STYLES_KEY })
        .map(([, people]) => (sub ? people?.[sub]?.[change.part] : undefined))
        .find((id) => id !== undefined);
      // A later choice of the same part has already replaced it on screen.
      if (now === undefined || now === change.id) paint({ part: change.part, id: change.from });
      setDone(null);
      setError(refusal(err));
    },
    onSettled: async () => {
      if (client.isMutating({ mutationKey: EQUIP_KEY }) > 1) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: STYLES_KEY }),
        client.invalidateQueries({ queryKey: COLLECTION_ME_KEY }),
      ]);
    },
  });
  const paintApp = (on: boolean) =>
    client.setQueriesData<Record<string, WornStyles>>({ queryKey: STYLES_KEY }, (people) =>
      people && sub && people[sub] ? { ...people, [sub]: { ...people[sub], app_background: on } } : undefined,
    );
  const behindApp = useMutation({
    mutationKey: EQUIP_KEY,
    scope: { id: "collection-equip" },
    mutationFn: (on: boolean) => putEquip({ app_background: on }),
    onError: (err, on) => {
      paintApp(!on);
      setError(refusal(err));
    },
    onSettled: () => client.invalidateQueries({ queryKey: STYLES_KEY }),
  });
  const wear = (pick: Pick) => {
    const from = worn[pick.part];
    // A list still loading must not land on top of the choice; `onSettled` reads it again.
    void client.cancelQueries({ queryKey: STYLES_KEY });
    void client.cancelQueries({ queryKey: COLLECTION_ME_KEY });
    paint(pick);
    equip.mutate({ ...pick, from });
  };
  const reset = () => {
    setHovered(null);
    setHeld(null);
    setAsking(null);
    setError(null);
  };

  const previewed = hovered ?? asking ?? held;
  return {
    /** The open tab, or null while the panel is shut. */
    part,
    worn,
    shown: (part !== null && previewed ? { ...worn, [previewed.part]: previewed.id } : worn) as WornStyles &
      EquippedStyles,
    previewed,
    asking,
    done,
    error,
    open: (next: StylePart) => {
      if (next !== part) reset();
      setPart(next);
    },
    close: () => {
      reset();
      setDone(null);
      setPart(null);
    },
    /** Lay an option over the profile, or take it off again (null). Saves nothing. */
    preview: (id: string | null) => setHovered(id !== null && part ? { part, id } : null),
    /** The pointer left the panel: back to what is worn. */
    release: () => {
      setHovered(null);
      setHeld(null);
    },
    /**
     * Wear `item`. A locked one only stays on as a preview. `items` is the open tab's list, to know whether what is
     * worn now can come back.
     */
    choose: (item: ViewItem, items: readonly ViewItem[]) => {
      if (!part) return;
      const pick = { part, id: item.id };
      setError(null);
      if (!item.owned) {
        setAsking(null);
        setHeld(pick);
        return;
      }
      if (item.id === worn[part]) return reset();
      const current = items.find((other) => other.id === worn[part]);
      if (current?.grandfathered && asking?.id !== item.id) {
        setAsking(pick);
        return;
      }
      reset();
      wear(pick);
      setDone({ part, name: item.name, undo: current?.grandfathered ? null : { part, id: worn[part] } });
    },
    /** "Also show it behind the app": what is worn, never what is only being tried. */
    behindApp: worn.app_background === true,
    setBehindApp: (on: boolean) => {
      setError(null);
      void client.cancelQueries({ queryKey: STYLES_KEY });
      paintApp(on);
      behindApp.mutate(on);
    },
    keep: () => setAsking(null),
    undo: () => {
      if (!done?.undo) return;
      reset();
      wear(done.undo);
      setDone(null);
    },
  };
}
export type StyleEditor = ReturnType<typeof useStyleEditor>;

/** The open tab's options. Asked for only while the panel is open. */
export function useStyleOptions(part: StylePart) {
  const me = useCollectionMe();
  return { items: me.data ? partItems(me.data, part) : null, failed: me.isError, retry: () => void me.refetch() };
}
