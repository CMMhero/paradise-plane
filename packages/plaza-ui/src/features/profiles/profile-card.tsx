import { cardInitials, cardModel, type CardModel, type CardSection, type ProfileView } from "@plaza/contracts";
import { ExternalLink, Globe, Lock } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";

export const initialsOf = cardInitials;

/**
 * The profile card. What goes where is decided by `cardModel` in the contracts package; the public
 * page (`apps/server/src/modules/profiles/page.ts`) draws from the same model, so this and
 * `/@handle` stay one design. Change a layout rule there, not here.
 */

const SIZE = { lg: "size-18 text-24", sm: "size-14 text-20" } as const;

/** The photo, or initials on the accent colour when there is none or it fails to load. */
export function ProfileFace({
  name,
  url,
  colour,
  size = "sm",
  ring = false,
}: {
  name: string;
  url: string | null;
  colour: string;
  size?: keyof typeof SIZE;
  ring?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const frame = `${SIZE[size]} ${ring ? "border-4 border-subtle" : ""} shrink-0 rounded-full`;
  return url && failed !== url ? (
    <img
      src={url}
      alt={`Photo of ${name}`}
      width={size === "lg" ? 72 : 56}
      height={size === "lg" ? 72 : 56}
      referrerPolicy="no-referrer"
      onError={() => setFailed(url)}
      className={`${frame} bg-layer-2 object-cover`}
    />
  ) : (
    <span
      className={`${frame} grid place-items-center font-semibold text-on-color`}
      style={{ background: colour }}
      aria-hidden
    >
      {initialsOf(name)}
    </span>
  );
}

const LINK_STYLE = {
  soft: "rounded-lg border bg-surface-1 px-3 hover:bg-layer-2",
  outline: "rounded-lg border bg-transparent px-3 hover:bg-layer-2",
  solid: "rounded-full border border-transparent px-4 text-on-color hover:brightness-110",
} as const;

/**
 * Photo, name, email, placement, headline, handle, bio and links on the owner's accent colour and
 * in their layout. `status` sits beside the handle and `actions` beside the photo.
 */
export function ProfileHeader({ card, status, actions }: { card: CardModel; status?: ReactNode; actions?: ReactNode }) {
  const minimal = card.cover === "none";
  const colour = card.accent.color;
  return (
    <section className="@container overflow-hidden rounded-xl border bg-layer-1" aria-label="Profile">
      {card.cover !== "none" && (
        <div
          className={card.cover === "tall" ? "h-32" : "h-20"}
          style={{ background: `linear-gradient(135deg, ${colour}, #1d1a1a)` }}
        />
      )}
      <div className={`flex flex-col gap-4 px-5 pb-5 ${minimal ? "pt-5" : ""}`}>
        <div className={`flex flex-wrap justify-between gap-3 ${minimal ? "items-center" : "-mt-9 items-end"}`}>
          <ProfileFace
            name={card.name}
            url={card.avatar.url}
            colour={colour}
            size={card.avatar.size}
            ring={card.avatar.ring}
          />
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight break-words">{card.name}</h1>
          {card.email && (
            <p className="text-14 break-all text-secondary">
              <a href={`mailto:${card.email}`} className="text-accent-primary hover:underline">
                {card.email}
              </a>
            </p>
          )}
          {card.placement.length > 0 && (
            <ul className="my-0.5 flex flex-wrap gap-1.5">
              {card.placement.map((part) => (
                <li key={part} className="rounded-full bg-layer-2 px-2.5 py-0.5 text-12 font-medium">
                  {part}
                </li>
              ))}
            </ul>
          )}
          {card.headline && <p className="text-secondary break-words">{card.headline}</p>}
          {(card.handle || status) && (
            <p className="flex flex-wrap items-center gap-2 text-14 text-secondary">
              {card.handle ? <span>@{card.handle}</span> : <span>No handle yet</span>}
              {status}
            </p>
          )}
        </div>
        {card.bio && <p className="max-w-prose whitespace-pre-line break-words">{card.bio}</p>}
        {card.links.length > 0 && (
          <ul className="grid gap-2 @md:grid-cols-2">
            {card.links.map((link, index) => (
              <li key={`${index}-${link.url}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className={`flex items-center justify-between gap-2 py-2.5 text-14 font-medium break-all focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none ${LINK_STYLE[card.linkStyle]}`}
                  style={card.linkStyle === "solid" ? { background: colour } : undefined}
                >
                  {link.label}
                  <ExternalLink className="size-4 shrink-0 opacity-70" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function PublicBadge({ isPublic }: { isPublic: boolean }) {
  return isPublic ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 text-12 font-medium text-success-primary">
      <Globe className="size-3" aria-hidden /> Public
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-layer-2 px-2 py-0.5 text-12 font-medium text-secondary">
      <Lock className="size-3" aria-hidden /> Colleagues only
    </span>
  );
}

const SHADE = ["var(--bg-layer-2)", 30, 55, 80, 100] as const;

function cellColour(level: number, colour: string): string {
  if (level < 0) return "transparent";
  const share = SHADE[level];
  return typeof share === "number" ? `color-mix(in srgb, ${colour} ${share}%, transparent)` : String(share);
}

function SectionBody({ section, colour }: { section: CardSection; colour: string }) {
  switch (section.key) {
    case "badges":
      return section.empty ? (
        <p className="text-12 text-secondary">No badges yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {section.badges.map((badge) => (
            <li
              key={badge.code}
              className="inline-flex items-center gap-1 rounded-full bg-layer-2 px-2.5 py-0.5 text-12 font-medium"
            >
              <span aria-hidden>{badge.emoji}</span> {badge.name} <small className="text-secondary">{badge.tier}</small>
            </li>
          ))}
        </ul>
      );
    case "streak":
    case "xp":
      return (
        <dl className="flex gap-8">
          {section.stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse">
              <dt className="text-12 text-secondary">{stat.label}</dt>
              <dd className="text-24 font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      );
    case "heatmap":
      return (
        <>
          <div className="max-w-full overflow-x-auto">
            <div
              className="inline-grid w-max grid-flow-col gap-[3px]"
              style={{ gridTemplateRows: "repeat(7, 0.625rem)" }}
              role="img"
              aria-label={section.label}
            >
              {section.cells.map((cell) => (
                <span
                  key={cell.date}
                  className="size-2.5 rounded-[2px]"
                  style={{ background: cellColour(cell.level, colour) } satisfies CSSProperties}
                />
              ))}
            </div>
          </div>
          <p className="mt-2 text-12 text-secondary">{section.caption}</p>
        </>
      );
  }
}

/** The sections (badges, streak, XP, heatmap) as cards, in the owner's order. */
export function ProfileSections({ card }: { card: CardModel }) {
  if (card.sections.length === 0) return null;
  return (
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @xl:grid-cols-2">
        {card.sections.map((section) => (
          <section
            key={section.key}
            className={`rounded-xl border bg-layer-1 p-5 ${section.key === "heatmap" ? "@xl:col-span-2" : ""}`}
            aria-labelledby={`block-${section.key}`}
          >
            <h2 id={`block-${section.key}`} className="mb-3 text-14 font-semibold">
              {section.title}
            </h2>
            <SectionBody section={section} colour={card.accent.color} />
          </section>
        ))}
      </div>
    </div>
  );
}

/** The card model for a profile as Space has it. Colleagues see an empty badges card; the public page drops it. */
export const modelOf = (view: ProfileView, showEmpty = true): CardModel =>
  cardModel({
    name: view.name,
    handle: view.handle,
    headline: view.headline,
    bio: view.bio,
    links: view.links,
    accent: view.accent,
    layout: view.layout,
    avatarUrl: view.avatar_url,
    blocks: view.blocks,
    showEmpty,
  });

/**
 * The whole card: header and sections. The editor's preview, your profile and a colleague's page
 * all render through this, so what you preview is what gets shown.
 */
export function ProfileCard({
  view,
  status,
  actions,
  showEmpty = true,
}: {
  view: ProfileView;
  status?: ReactNode;
  actions?: ReactNode;
  showEmpty?: boolean;
}) {
  const card = modelOf(view, showEmpty);
  return (
    <div className="flex flex-col gap-4">
      <ProfileHeader card={card} status={status} actions={actions} />
      <ProfileSections card={card} />
    </div>
  );
}
