import {
  cardInitials,
  cardModel,
  type CardLink,
  type CardModel,
  type CardSection,
  DEFAULT_STYLES,
  type EquippedStyles,
  type ProfileView,
} from "@plaza/contracts";
import { ExternalLink, Globe, Link2, Lock } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Hint } from "../../components/ui/tooltip";
import { AvatarBorder, ProfileFrame, StyledName } from "../../components/cosmetics";
import { Badge } from "../../components/ui/badge";
import { safeHref } from "../../lib/safe-href";

export const initialsOf = cardInitials;

/**
 * The profile card. What goes where is decided by `cardModel` in the contracts package; the public
 * page (`apps/server/src/modules/profiles/page.ts`) draws from the same model, so this and
 * the public page stay one design. Change a layout rule there, not here.
 */

/** The card surface per `theme.card`: Space's layer, an outline on the page, or a tint of the accent. */
const SURFACE = {
  filled: "bg-layer-1",
  outlined: "border border-subtle bg-transparent",
  tinted: "border border-transparent",
} as const;

const surfaceStyle = (card: CardModel): CSSProperties | undefined =>
  card.cardStyle === "tinted"
    ? { background: `color-mix(in srgb, ${card.accent.color} 12%, var(--bg-layer-1))` }
    : undefined;

const SIZE = { lg: "size-18 text-24", sm: "size-14 text-20" } as const;

/** The photo, or initials on the accent colour when there is none or it fails to load. */
export function ProfileFace({
  name,
  url,
  colour,
  size = "sm",
  ring = false,
  border = DEFAULT_STYLES.border,
}: {
  name: string;
  url: string | null;
  colour: string;
  size?: keyof typeof SIZE;
  ring?: boolean;
  /** The avatar border they wear (Collection); `none` draws nothing extra. */
  border?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const frame = `${SIZE[size]} ${ring ? "border-4 border-subtle" : ""} aspect-square shrink-0 rounded-full`;
  const face =
    url && failed !== url ? (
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
  return (
    <AvatarBorder border={border} size={size === "lg" ? 72 : 56}>
      {face}
    </AvatarBorder>
  );
}

const LINK_STYLE = {
  soft: "rounded-lg bg-layer-2 px-3 hover:bg-layer-3",
  outline: "rounded-lg border bg-transparent px-3 hover:bg-layer-2",
  solid: "rounded-full border border-transparent px-4 text-on-color hover:brightness-110",
} as const;

/**
 * Photo, name, email, placement, headline, handle, bio and links on the owner's accent colour and
 * in their layout. `status` sits beside the handle and `actions` beside the photo.
 */
export function ProfileHeader({
  card,
  status,
  actions,
  styles = DEFAULT_STYLES,
}: {
  card: CardModel;
  status?: ReactNode;
  actions?: ReactNode;
  /** What the owner wears from the Collection: avatar border and name style. */
  styles?: EquippedStyles;
}) {
  const minimal = card.cover === "none";
  const colour = card.accent.color;
  return (
    <section
      className={`@container overflow-hidden rounded-xl ${SURFACE[card.cardStyle]}`}
      style={surfaceStyle(card)}
      aria-label="Profile"
    >
      {card.cover !== "none" && <ProfileBanner card={card} />}
      <div className={`flex flex-col gap-4 px-5 pb-5 ${minimal ? "pt-5" : ""}`}>
        <div
          className={`relative z-10 flex flex-wrap justify-between gap-3 ${minimal ? "items-center" : "-mt-9 items-end"}`}
        >
          <ProfileFace
            name={card.name}
            url={card.avatar.url}
            colour={colour}
            size={card.avatar.size}
            ring={card.avatar.ring}
            border={styles.border}
          />
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight break-words">
            <StyledName nameStyle={styles.name_style}>{card.name}</StyledName>
          </h1>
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
                <Badge key={part} variant="secondary" className="px-2.5" asChild>
                  <li>{part}</li>
                </Badge>
              ))}
            </ul>
          )}
          {card.headline && <p className="text-secondary break-words">{card.headline}</p>}
          {status && <p className="flex flex-wrap items-center gap-2 text-14 text-secondary">{status}</p>}
        </div>
        {card.bio && <p className="max-w-prose whitespace-pre-line break-words">{card.bio}</p>}
      </div>
    </section>
  );
}

/** The cover: the banner's colours, with the Space cover photo on top when the banner shows it. */
export function ProfileBanner({ card }: { card: CardModel }) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = card.banner.image && failed !== card.banner.image ? card.banner.image : null;
  return (
    <div
      className={`relative ${card.cover === "tall" ? "h-32" : "h-20"}`}
      style={{ background: card.banner.background }}
      data-testid="profile-banner"
    >
      {image && (
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(image)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  );
}

/** A link's favicon from Plaza's own cache, or the generic link icon. Never the site itself. */
function LinkIcon({ link }: { link: CardLink }) {
  const [failed, setFailed] = useState(false);
  return link.icon && !failed ? (
    <img
      src={link.icon}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="size-4 shrink-0 rounded-[3px] object-contain"
    />
  ) : (
    <Link2 className="size-4 shrink-0" aria-hidden />
  );
}

function LinksBody({ links, card }: { links: CardLink[]; card: CardModel }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))] gap-2">
      {links.map((link, index) => (
        <li key={`${index}-${link.url}`}>
          <Hint label={link.label}>
            <a
              href={safeHref(link.url)}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              aria-label={link.platform ? `${link.primary} on ${link.secondary}` : undefined}
              className={`flex items-center gap-2.5 py-2.5 text-14 font-medium focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none ${LINK_STYLE[card.linkStyle]}`}
              style={card.linkStyle === "solid" ? { background: card.accent.color } : undefined}
            >
              <LinkIcon link={link} />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="break-words">{link.primary}</span>
                <span className="text-12 font-regular break-all opacity-75">{link.secondary}</span>
              </span>
              <ExternalLink className="ml-auto size-4 shrink-0 opacity-70" aria-hidden />
            </a>
          </Hint>
        </li>
      ))}
    </ul>
  );
}

export function PublicBadge({ isPublic }: { isPublic: boolean }) {
  return isPublic ? (
    <Badge className="bg-success-subtle text-success-primary">
      <Globe aria-hidden /> Public
    </Badge>
  ) : (
    <Badge variant="secondary" className="text-secondary">
      <Lock aria-hidden /> Colleagues only
    </Badge>
  );
}

const SHADE = ["var(--bg-layer-2)", 30, 55, 80, 100] as const;

function cellColour(level: number, colour: string): string {
  if (level < 0) return "transparent";
  const share = SHADE[level];
  return typeof share === "number" ? `color-mix(in srgb, ${colour} ${share}%, transparent)` : String(share);
}

function SectionBody({ section, card }: { section: CardSection; card: CardModel }) {
  const colour = card.accent.color;
  switch (section.key) {
    case "badges":
      return section.empty ? (
        <p className="text-12 text-secondary">No badges yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {section.badges.map((badge) => (
            <Badge key={badge.code} variant="secondary" className="px-2.5" asChild>
              <li>
                <span aria-hidden>{badge.emoji}</span> {badge.name}{" "}
                <small className="text-secondary">{badge.tier}</small>
              </li>
            </Badge>
          ))}
        </ul>
      );
    case "streak":
    case "xp":
      return (
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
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
    case "links":
      return <LinksBody links={section.links} card={card} />;
  }
}

/** A card's grid lines at 4, 2 and 1 columns, read by the container-query classes on the card. */
export const bentoStyle = (section: CardSection) =>
  ({
    "--c4": section.place[4].column,
    "--r4": section.place[4].row,
    "--c2": section.place[2].column,
    "--r2": section.place[2].row,
    "--c1": section.place[1].column,
    "--r1": section.place[1].row,
  }) as CSSProperties;

/** Same breakpoints as `BENTO_BREAKPOINTS_REM` (24rem: 2 columns, 40rem: 4), which the public page uses too. */
const BENTO_GRID = "grid grid-cols-1 gap-4 @min-[24rem]:grid-cols-2 @min-[40rem]:grid-cols-4";
const BENTO_CELL =
  "min-w-0 [grid-column:var(--c1)] [grid-row:var(--r1)] @min-[24rem]:[grid-column:var(--c2)] @min-[24rem]:[grid-row:var(--r2)] @min-[40rem]:[grid-column:var(--c4)] @min-[40rem]:[grid-row:var(--r4)]";

/**
 * The sections (badges, streak, season, heatmap, links) as a bento: each card on whole cells at
 * the place `cardModel` packed it, so rows never have holes, at 4, 2 or 1 columns by the width of
 * the container (the editor preview narrows like a phone).
 */
export function ProfileSections({ card }: { card: CardModel }) {
  if (card.sections.length === 0) return null;
  return (
    <div className="@container">
      <div className={BENTO_GRID} data-testid="profile-bento">
        {card.sections.map((section) => (
          <section
            key={section.key}
            className={`rounded-xl p-5 ${SURFACE[card.cardStyle]} ${BENTO_CELL}`}
            style={{ ...surfaceStyle(card), ...bentoStyle(section) }}
            aria-labelledby={`block-${section.key}`}
          >
            <h2 id={`block-${section.key}`} className="mb-3 text-14 font-semibold">
              {section.title}
            </h2>
            <SectionBody section={section} card={card} />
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
    headline: view.headline,
    bio: view.bio,
    links: view.links,
    accent: view.accent,
    layout: view.layout,
    theme: view.theme,
    coverUrl: view.cover_url,
    linkIcons: view.link_icons,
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
  styles = DEFAULT_STYLES,
}: {
  view: ProfileView;
  status?: ReactNode;
  actions?: ReactNode;
  showEmpty?: boolean;
  /** What the owner wears from the Collection (border, name, card frame, background). */
  styles?: EquippedStyles;
}) {
  const card = modelOf(view, showEmpty);
  return (
    <ProfileFrame cardStyle={styles.card_style} background={styles.background}>
      <div className="flex flex-col gap-4">
        <ProfileHeader card={card} status={status} actions={actions} styles={styles} />
        <ProfileSections card={card} />
      </div>
    </ProfileFrame>
  );
}
