import { useMemo, type ReactNode } from "react";
import { showcaseFacts } from "../../features/lobby/item-facts";
import { SHOWCASE_NOTE, useShowcase, useShowcaseOf } from "../../features/lobby/showcase-api";
import { useLobbyMe } from "../../features/lobby/use-lobby";
import { useCollectionMe } from "../../lib/collection-api";
import type { Persona } from "./persona";
import { gotFrom, ShowcaseTiles } from "./showcase-tiles";

/**
 * Showcases on the pages: on top of the Collection and on a profile. The showcase is automatic (the person's rarest
 * things), so all of it is only to look at.
 */

function Section({
  label,
  testId,
  note,
  children,
}: {
  label: string;
  testId: string;
  note: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      data-testid={testId}
      data-plate
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-3"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1">
        <h2 className="text-14 font-semibold">Showcase</h2>
        {note && <p className="text-12 text-secondary">{SHOWCASE_NOTE}</p>}
      </div>
      {children}
    </section>
  );
}

/** You, for your own things: your figure and your picture. Null until they are loaded. */
export function useOwnPersona(): Persona | null {
  const me = useLobbyMe().data;
  return useMemo(() => (me ? { avatar: me.avatar, picture: me.photo_url } : null), [me]);
}

/** Your own showcase in tiles, with how you got each thing from your Collection. For the lobby panel and the strip. */
export function OwnShowcaseTiles({ sub = null, name, strip }: { sub?: string | null; name: string; strip?: boolean }) {
  const items = useShowcase().data?.items ?? [];
  const collection = useCollectionMe().data;
  const persona = useOwnPersona();
  return (
    <ShowcaseTiles
      sub={sub}
      name={name}
      items={items}
      persona={persona}
      gotOf={(item) => ({ how: showcaseFacts(collection, item).how })}
      own
      strip={strip}
    />
  );
}

/**
 * Your own showcase, a short strip on top of the Collection: the same rarest things that float beside
 * your figure, with one line saying nobody has to choose them. Nothing while loading, on an error or
 * when there is nothing yet.
 */
export function OwnShowcase({ name }: { name: string }) {
  const items = useShowcase().data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <Section label="Your showcase" testId="own-showcase" note>
      <OwnShowcaseTiles name={name} strip />
    </Section>
  );
}

/**
 * Someone's showcase, only to look at, for a profile. Renders nothing while loading, on an error and
 * when there is nothing to show, so a profile without a showcase shows no empty box. On your own
 * profile (`own`) it carries the line about where it comes from.
 */
export function ProfileShowcase({ sub, name, own = false }: { sub: string; name: string; own?: boolean }) {
  const { data } = useShowcaseOf(sub);
  const persona = useMemo(() => ({ avatar: data?.avatar ?? null, picture: data?.picture ?? null }), [data]);
  const items = data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <Section label="Showcase" testId="profile-showcase" note={own}>
      <ShowcaseTiles sub={sub} name={name} items={items} persona={persona} gotOf={gotFrom(data?.got)} own={own} />
    </Section>
  );
}
