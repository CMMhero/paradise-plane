import {
  type BentoPlacement,
  cardInitials,
  cardModel,
  type CardLink,
  type CardMedal,
  type CardModel,
  type CardSection,
  DEFAULT_STYLES,
  type EquippedStyles,
  type ProfileView,
  type StatKey,
} from "@plaza/contracts";
import { CalendarRange, ExternalLink, Flame, Gauge, Globe, Layers, Link2, Lock, Sparkles } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Medal } from "../../components/achievements/medal";
import { cardArtUrl } from "../../components/cards/card-art";
import { cardOfRef } from "../../components/cards/card-ref";
import { InspectableCardThumb } from "../../components/cards/card-thumb";
import { RARITY_INFO, type Rarity } from "../../components/cards/card-model";
import { HeatmapGrid } from "../../components/streak/heatmap";
import { TrophyCup } from "../../components/cards/trophy-cup";
import { Hint } from "../../components/ui/tooltip";
import { AvatarBorder, ProfileFrame, StyledName, TitleLine } from "../../components/cosmetics";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { safeHref } from "../../lib/safe-href";
import { cn } from "../../lib/utils";
import { PartEdit, type EditPart } from "./customise/part-edit";
import { ProfileRoleTag } from "./role-chip";
import "./profile-card.css";
import "./profile-stage.css";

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

/** A thin bar for a 0..1 share in the accent colour, read out as `label`. */
export function ProgressBar({
  value,
  label,
  colour,
  className,
}: {
  value: number;
  label: string;
  /** The owner's accent; Space's accent without one. */
  colour?: string;
  className?: string;
}) {
  const share = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("h-1.5 overflow-hidden rounded-full bg-layer-3", className)}
      data-testid="profile-bar"
    >
      <div
        className="h-full rounded-full bg-accent-primary"
        style={{ width: `${Math.round(share * 1000) / 10}%`, ...(colour ? { background: colour } : {}) }}
      />
    </div>
  );
}

/**
 * The hero: cover, the photo in the avatar border they wear, the display name in their name style
 * (the full name under it), email, placement chips, headline, status, the level with its XP bar,
 * and the bio. `status` sits under the headline and `actions` beside the photo.
 */
export function ProfileHeader({
  card,
  status,
  actions,
  styles = DEFAULT_STYLES,
  onEditPart,
  onNavigate,
}: {
  card: CardModel;
  status?: ReactNode;
  actions?: ReactNode;
  /** What the owner wears from the Collection: avatar border and name style. */
  styles?: EquippedStyles;
  /** Your own profile only: puts a pencil on each part you can restyle. */
  onEditPart?: EditPart;
  /** A link in the header was followed (the popup closes itself). */
  onNavigate?: () => void;
}) {
  const minimal = card.cover === "none";
  const colour = card.accent.color;
  return (
    <section
      data-plate
      className={`@container relative overflow-hidden rounded-xl ${SURFACE[card.cardStyle]}`}
      style={surfaceStyle(card)}
      aria-label="Profile"
    >
      {card.cover !== "none" && <ProfileBanner card={card} />}
      {onEditPart && (
        <div className={cn("z-10 flex gap-1.5", minimal ? "px-5 pt-4" : "absolute top-3 left-3")}>
          <PartEdit part="card_style" text="Frame" onEdit={onEditPart} />
          <PartEdit part="background" text="Background" onEdit={onEditPart} />
        </div>
      )}
      <div className={`flex flex-col gap-3 px-5 pb-5 @min-[40rem]:px-6 ${minimal ? "pt-5" : ""}`}>
        <div
          className={`relative z-10 flex flex-wrap justify-between gap-3 ${minimal ? "items-center" : "-mt-10 items-end"}`}
        >
          <div className="relative">
            <ProfileFace
              name={card.name}
              url={card.avatar.url}
              colour={colour}
              size={card.avatar.size}
              ring={card.avatar.ring}
              border={styles.border}
            />
            {onEditPart && <PartEdit part="border" onEdit={onEditPart} className="absolute -right-1 -bottom-1" />}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className="flex flex-col gap-1.5 @min-[40rem]:flex-row @min-[40rem]:items-end @min-[40rem]:justify-between @min-[40rem]:gap-6">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 text-28 leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
                <StyledName nameStyle={styles.name_style}>{card.displayName}</StyledName>
              </h1>
              {onEditPart && <PartEdit part="name_style" onEdit={onEditPart} />}
              <ProfileRoleTag card={card} onNavigate={onNavigate} />
            </div>
            {onEditPart ? (
              <div className="flex min-w-0 items-center gap-2">
                <TitleLine id={styles.title} className="min-w-0 text-14 text-secondary" />
                {styles.title === DEFAULT_STYLES.title ? (
                  <PartEdit part="title" text="Add a title" onEdit={onEditPart} />
                ) : (
                  <PartEdit part="title" onEdit={onEditPart} />
                )}
              </div>
            ) : (
              <TitleLine id={styles.title} className="text-14 text-secondary" />
            )}
            {card.fullName && <p className="text-14 break-words text-secondary">{card.fullName}</p>}
            {card.email && (
              <p className="text-14 text-secondary [overflow-wrap:anywhere]">
                <a href={`mailto:${card.email}`} className="text-accent-primary hover:underline">
                  {card.email}
                </a>
              </p>
            )}
            {card.placement.length > 0 && (
              <ul className="my-1 flex flex-wrap gap-1.5">
                {card.placement.map((part) => (
                  <Badge key={part} variant="secondary" className="px-2.5" asChild>
                    <li>{part}</li>
                  </Badge>
                ))}
              </ul>
            )}
            {card.headline && <p className="break-words text-secondary">{card.headline}</p>}
            {status && <p className="flex flex-wrap items-center gap-2 text-14 text-secondary">{status}</p>}
          </div>
          {card.level && (
            <div
              className="flex w-full shrink-0 flex-col gap-1.5 rounded-lg bg-layer-2/60 p-3 @min-[40rem]:w-60"
              data-testid="profile-level"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-14 font-semibold">Level {card.level.level}</span>
                <span className="text-12 text-secondary tabular-nums">{card.level.caption}</span>
              </div>
              <ProgressBar value={card.level.progress} label={card.level.caption} colour={colour} />
            </div>
          )}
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
      className={`relative ${card.cover === "tall" ? "h-36 @min-[40rem]:h-44" : "h-24 @min-[40rem]:h-32"}`}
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
              className={`flex items-center gap-2.5 py-2.5 text-14 font-medium focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none ${LINK_STYLE[card.linkStyle]}`}
              style={card.linkStyle === "solid" ? { background: card.accent.color } : undefined}
            >
              <LinkIcon link={link} />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="[overflow-wrap:anywhere]">{link.primary}</span>
                <span className="text-12 font-regular opacity-75 [overflow-wrap:anywhere]">{link.secondary}</span>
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

function MedalTile({ medal }: { medal: CardMedal }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-1 text-center" data-medal={medal.code}>
      <Medal code={medal.code} tier={medal.tone} size={48} />
      <span className="line-clamp-2 text-12 leading-tight font-medium break-words">{medal.name}</span>
      <span className="text-10 text-secondary">{medal.tier}</span>
    </li>
  );
}

const MEDAL_GRID = "grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-x-2 gap-y-3";

function AchievementsBody({ section }: { section: Extract<CardSection, { key: "achievements" }> }) {
  const [open, setOpen] = useState(false);
  if (section.empty) return <p className="text-12 text-secondary">{section.summary}</p>;
  const rest = section.medals.length - section.shown;
  const medals = open ? section.medals : section.medals.slice(0, section.shown);
  return (
    <>
      <ul className={MEDAL_GRID} data-testid="profile-medals">
        {medals.map((medal) => (
          <MedalTile key={medal.code} medal={medal} />
        ))}
      </ul>
      {rest > 0 && (
        <Button
          variant="link"
          className="mt-2 min-h-10 px-0"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
        >
          {open ? "Show fewer" : `${rest} more`}
        </Button>
      )}
    </>
  );
}

/**
 * The card showcase: pinned cards first, then the rarest, each as the real card face (rarity border,
 * finish, glow) you can tap to inspect, with its name and rarity under it. A card the catalog no
 * longer knows shows its art. With no cards, a line says so.
 */
function CardsBody({ section }: { section: Extract<CardSection, { key: "cards" }> }) {
  if (section.empty)
    return (
      <p className="rounded-lg border border-dashed border-subtle px-4 py-6 text-center text-14 text-secondary">
        No cards to show yet. Cards pulled from packs show up here, pinned ones first.
      </p>
    );
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-x-3 gap-y-4" data-testid="profile-cards">
      {section.cards.map((entry) => {
        const found = cardOfRef(entry.id, entry.finish);
        const tone = RARITY_INFO[entry.rarity as Rarity]?.color;
        return (
          <li key={`${entry.id}:${entry.finish}`} className="flex min-w-0 flex-col gap-1.5" data-card={entry.id}>
            {found ? (
              <InspectableCardThumb card={found.card} finish={found.finish} />
            ) : (
              <img
                src={cardArtUrl(entry.art)}
                alt={entry.label}
                loading="lazy"
                draggable={false}
                className="aspect-[63/88] w-full rounded-lg bg-layer-2 object-contain text-10 text-secondary"
              />
            )}
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-12 font-medium">{entry.name}</span>
              <span className="flex items-center gap-1 text-11 text-secondary">
                {tone && <span className="size-1.5 shrink-0 rounded-full" style={{ background: tone }} aria-hidden />}
                {entry.rarityLabel}
                {entry.finish !== "standard" && <span className="capitalize">· {entry.finish}</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const STAT_ICON: Record<StatKey, typeof Flame> = { streak: Flame, xp: Gauge, level: Sparkles, cards_owned: Layers };

/**
 * A stat tile: title, big value, a line under it and the bar. Narrow (a quarter of the bento) it
 * stacks; as wide as a phone it lays out in a row, title and line left, value right, so four tiles
 * stacked on a phone stay short.
 */
/** A completion ring in the owner's accent, the percent inside. Same drawing as the public page's. */
function Ring({ share, colour, label }: { share: number; colour: string; label: string }) {
  const filled = Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10;
  return (
    <span role="img" aria-label={label} className="relative grid size-13 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3.5" stroke="var(--bg-layer-3)" />
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          stroke={colour}
          strokeDasharray={`${filled} 100`}
        />
      </svg>
      <span className="text-11 font-semibold tabular-nums" aria-hidden>
        {Math.round(share * 100)}%
      </span>
    </span>
  );
}

function StatTile({ section, colour }: { section: Extract<CardSection, { key: StatKey }>; colour: string }) {
  const Icon = STAT_ICON[section.key];
  return (
    <div className="@container">
      <div className="grid @min-[16rem]:grid-cols-[1fr_auto] @min-[16rem]:items-center @min-[16rem]:gap-x-3">
        <h2
          id={`block-${section.key}`}
          className="mb-1 flex items-center gap-1.5 text-12 font-medium text-secondary @min-[16rem]:mb-0"
        >
          <Icon className="size-3.5" aria-hidden />
          {section.title}
        </h2>
        <p className="text-24 leading-tight font-semibold tabular-nums @min-[16rem]:col-start-2 @min-[16rem]:row-span-2 @min-[16rem]:row-start-1">
          {section.value}
        </p>
        <p className="mt-0.5 text-12 text-secondary @min-[16rem]:col-start-1 @min-[16rem]:row-start-2">
          {section.detail}
        </p>
      </div>
      {section.progress !== null && (
        <ProgressBar className="mt-2.5" value={section.progress} label={section.progressLabel ?? ""} colour={colour} />
      )}
    </div>
  );
}

function SectionBody({ section, card }: { section: CardSection; card: CardModel }) {
  const colour = card.accent.color;
  switch (section.key) {
    case "achievements":
      return <AchievementsBody section={section} />;
    case "streak":
    case "xp":
    case "level":
    case "cards_owned":
      return <StatTile section={section} colour={colour} />;
    case "collection":
      return (
        <div className="@container">
          {/* Four in a row, or two by two: never so narrow that "Achievements" breaks inside the word. */}
          <ul className="grid grid-cols-1 gap-x-2 gap-y-3 @min-[11rem]:grid-cols-2 @min-[22rem]:grid-cols-4">
            {section.rings.map((ring) => (
              <li key={ring.id} className="flex flex-col items-center gap-1 text-center">
                <Ring share={ring.share} colour={colour} label={`${ring.label}: ${ring.owned} of ${ring.total}`} />
                <span className="text-12 font-medium [overflow-wrap:normal]">{ring.label}</span>
                <span className="text-10 text-secondary tabular-nums">
                  {ring.owned.toLocaleString("en-US")} / {ring.total.toLocaleString("en-US")}
                </span>
              </li>
            ))}
          </ul>
          {section.facts.length > 0 && (
            <dl className="mt-3.5 flex flex-wrap gap-x-6 gap-y-1 pt-3 text-12">
              {section.facts.map((fact) => (
                <div key={fact.label} className="flex gap-1.5">
                  <dt className="text-secondary">{fact.label}</dt>
                  <dd className="font-semibold">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      );
    case "cards":
      return <CardsBody section={section} />;
    case "trophies":
      return (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3">
          {section.trophies.map((trophy, index) => (
            <li key={index} className="flex flex-col items-center gap-1 rounded-lg bg-layer-2/60 p-2 text-center">
              <TrophyCup tone={trophy.tone} className="h-12" />
              <span className="text-12 font-semibold">{trophy.label}</span>
              <span className="text-10 text-secondary">{trophy.detail}</span>
            </li>
          ))}
        </ul>
      );
    case "recent":
      return (
        <ul className="flex flex-col gap-2">
          {section.items.map((item, index) => (
            <li key={index} className="flex min-w-0 items-center gap-2.5">
              <Medal code={item.code} tier={item.tone} size={38} />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="line-clamp-2 text-14 font-medium [overflow-wrap:anywhere]">{item.name}</span>
                <span className="text-12 text-secondary">
                  {item.tier} · {item.date}
                </span>
              </span>
            </li>
          ))}
        </ul>
      );
    case "seasons":
      return (
        <ul className="flex flex-col gap-0.5">
          {section.rows.map((row) => (
            <li
              key={row.season}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-14 tabular-nums"
            >
              <span className="flex min-w-0 items-center gap-1.5 font-medium [overflow-wrap:anywhere]">
                <CalendarRange className="size-3.5 shrink-0 text-secondary" aria-hidden /> {row.label}
              </span>
              <span>{row.xp}</span>
              <span className={cn("text-right text-12", row.current ? "text-accent-primary" : "text-secondary")}>
                {row.rank}
              </span>
            </li>
          ))}
        </ul>
      );
    case "about":
      return <p className="max-w-prose whitespace-pre-line break-words">{section.text}</p>;
    case "heatmap":
      return (
        <HeatmapGrid
          cells={section.cells.map((cell) => ({ ...cell, rest: cell.weekend ? "weekend" : null }))}
          colour={colour}
          label={section.label}
          total={section.caption}
        />
      );
    case "links":
      return <LinksBody links={section.links} card={card} />;
  }
}

/** The summary beside a card's title, for the cards that have one. */
const summaryOf = (section: CardSection) =>
  section.key === "achievements" && !section.empty
    ? section.summary
    : section.key === "collection" || section.key === "cards"
      ? section.summary
      : null;

const isStat = (section: CardSection): section is Extract<CardSection, { key: StatKey }> =>
  section.key === "streak" || section.key === "xp" || section.key === "level" || section.key === "cards_owned";

/** A card's grid lines at 4, 2 and 1 columns, read by the container-query classes on the card. */
export const placeStyle = (place: BentoPlacement) =>
  ({
    "--c4": place[4].column,
    "--r4": place[4].row,
    "--c2": place[2].column,
    "--r2": place[2].row,
    "--c1": place[1].column,
    "--r1": place[1].row,
  }) as CSSProperties;

export const bentoStyle = (section: CardSection) => placeStyle(section.place);

/**
 * Same breakpoints as `BENTO_BREAKPOINTS_REM` (24rem: 2 columns, 40rem: 4) and the same row height
 * as `BENTO_ROW_REM` (5rem; the editor sets `--bento-row` taller to fit each tile's toolbar),
 * which the public page uses too. A row is at least that tall and grows with what is in it, so a card
 * never scrolls inside the page. Dense flow, so a small card back-fills a hole.
 */
export const BENTO_GRID =
  "grid grid-cols-1 gap-3 [--bento-row:5rem] [grid-auto-rows:minmax(var(--bento-row),auto)] grid-flow-row-dense @min-[24rem]:grid-cols-2 @min-[40rem]:grid-cols-4 @min-[40rem]:gap-4";
/** A cell of `BENTO_GRID`, placed by `placeStyle`: `w` columns by `h` rows at each width. */
export const BENTO_CELL =
  "min-w-0 min-h-0 [grid-column:var(--c1)] [grid-row:var(--r1)] @min-[24rem]:[grid-column:var(--c2)] @min-[24rem]:[grid-row:var(--r2)] @min-[40rem]:[grid-column:var(--c4)] @min-[40rem]:[grid-row:var(--r4)]";
/** The editor's tiles keep their dragged size: content taller than that scrolls inside. */
export const BENTO_SCROLL = "overflow-y-auto overscroll-contain [scrollbar-width:thin]";

/** A card's surface (`theme.card`) as a class and style, for the bento editor's tiles. */
export const cardSurface = (card: CardModel) => ({ className: SURFACE[card.cardStyle], style: surfaceStyle(card) });

/** A section's padding: stat tiles are narrow, so they sit a little tighter at the sides. */
export const sectionPadding = (section: CardSection) => (isStat(section) ? "px-4 py-5" : "p-5");

/** What goes inside a bento card: its title (stat tiles carry their own) and its body. */
export function SectionContent({ section, card }: { section: CardSection; card: CardModel }) {
  const summary = summaryOf(section);
  return (
    <>
      {!isStat(section) && (
        <h2 id={`block-${section.key}`} className="mb-3 flex flex-wrap items-baseline gap-x-2 text-14 font-semibold">
          {section.title}
          {summary && <span className="text-12 font-regular text-secondary">{summary}</span>}
        </h2>
      )}
      <SectionBody section={section} card={card} />
    </>
  );
}

/**
 * The sections as a bento: stat tiles, achievements, collection and the rest, each card on whole cells
 * (`w` columns by `h` rows) at the place `cardModel` packed it, so rows never have holes, at 4, 2 or
 * 1 columns by the width of the container (the editor preview narrows like a phone).
 */
export function ProfileSections({ card }: { card: CardModel }) {
  if (card.sections.length === 0) return null;
  return (
    <div className="@container">
      <div className={BENTO_GRID} data-testid="profile-bento">
        {card.sections.map((section) => (
          <section
            key={section.key}
            data-plate
            className={cn("rounded-xl", sectionPadding(section), SURFACE[card.cardStyle], BENTO_CELL)}
            style={{ ...surfaceStyle(card), ...bentoStyle(section) }}
            aria-labelledby={`block-${section.key}`}
            data-block={section.key}
          >
            <SectionContent section={section} card={card} />
          </section>
        ))}
      </div>
    </div>
  );
}

/** The card model for a profile as Space has it. Colleagues see an empty achievements card; the public page drops it. */
export const modelOf = (view: ProfileView, showEmpty = true): CardModel =>
  cardModel({
    name: view.name,
    displayName: view.display_name,
    headline: view.headline,
    bio: view.bio,
    links: view.links,
    accent: view.accent,
    layout: view.layout,
    theme: view.theme,
    coverUrl: view.cover_url,
    linkIcons: view.link_icons,
    wrapped: view.wrapped,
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
  after,
  onEditPart,
  onNavigate,
}: {
  view: ProfileView;
  status?: ReactNode;
  actions?: ReactNode;
  showEmpty?: boolean;
  /** More plates on the same tray after the sections, such as their lobby showcase. */
  after?: ReactNode;
  /** What the owner wears from the Collection (border, name, card frame, background). */
  styles?: EquippedStyles;
  /** Your own profile only: pencils on the parts of the header that open Customize. */
  onEditPart?: EditPart;
  /** A link in the header was followed (the popup closes itself). */
  onNavigate?: () => void;
}) {
  const card = modelOf(view, showEmpty);
  const framed = styles.card_style !== DEFAULT_STYLES.card_style;
  // On a worn background the body paints nothing (profile-stage.css): the background runs through every gap.
  const backed = styles.background !== DEFAULT_STYLES.background;
  return (
    <ProfileFrame
      cardStyle={styles.card_style}
      background={styles.background}
      className={backed ? "pz-profile-stage" : undefined}
    >
      {/* With a card frame the gaps between the plates are the plate colour (the frame is only the rim). Without one
          the plates must stand out on their own: a tray a step below the page, tinted with their accent, and plates
          raised on it by a hairline ring and a soft shadow (profile-card.css), in light and dark alike. */}
      <div
        className={cn("flex flex-col gap-3 rounded-2xl", framed ? "bg-layer-1 p-px" : "pz-profile-tray p-2.5 sm:p-3")}
        style={framed ? undefined : ({ "--pz-accent": card.accent.color } as CSSProperties)}
        data-testid="profile-body"
        data-framed={framed || undefined}
        data-stage={backed || undefined}
      >
        <ProfileHeader
          card={card}
          status={status}
          actions={actions}
          styles={styles}
          onEditPart={onEditPart}
          onNavigate={onNavigate}
        />
        <ProfileSections card={card} />
        {after}
      </div>
    </ProfileFrame>
  );
}
