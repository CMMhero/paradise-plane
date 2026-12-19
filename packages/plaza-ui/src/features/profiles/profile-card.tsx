import {
  PROFILE_ACCENTS,
  PROFILE_BLOCK_LABEL,
  type ProfileAccent,
  type ProfileBlockData,
  type ProfileLayout,
  type ProfileLink,
  type ProfileView,
} from "@plaza/contracts";
import { ExternalLink, Globe, Lock } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BadgeChip } from "../../components/achievements/achievement-list";
import { cn } from "../../lib/utils";

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const graphemes = new Intl.Segmenter("id", { granularity: "grapheme" });

export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? "")
    .join("")
    .toUpperCase() || "?";

export function ProfileFace({
  name,
  url,
  colour,
  minimal,
}: {
  name: string;
  url: string | null;
  colour: string;
  minimal: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const size = minimal ? "size-14 text-20" : "size-18 text-24";
  const ring = minimal ? "" : "border-4 border-subtle";
  return url && failed !== url ? (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(url)}
      className={`${size} ${ring} shrink-0 rounded-full bg-layer-2 object-cover`}
    />
  ) : (
    <span
      className={`${size} ${ring} grid shrink-0 place-items-center rounded-full font-semibold text-on-color`}
      style={{ background: colour }}
      aria-hidden
    >
      {initialsOf(name)}
    </span>
  );
}

/** Photo, name, headline, handle, bio and links, on the owner's accent colour and in their layout. */
export function ProfileHeader({
  name,
  avatarUrl = null,
  handle,
  headline,
  bio,
  links,
  accent,
  layout = "card",
  facts = [],
  status,
  actions,
}: {
  name: string;
  avatarUrl?: string | null;
  handle: string | null;
  headline: string;
  bio: string;
  links: readonly ProfileLink[];
  accent: ProfileAccent;
  layout?: ProfileLayout;
  /** Short lines under the handle, such as division, department and email. */
  facts?: readonly string[];
  status?: ReactNode;
  actions?: ReactNode;
}) {
  const colour = PROFILE_ACCENTS[accent];
  const minimal = layout === "minimal";
  const bold = layout === "bold";
  return (
    <section className="@container overflow-hidden rounded-xl border bg-layer-1" aria-label="Profile">
      {!minimal && (
        <div
          className={bold ? "h-32" : "h-20"}
          style={{ background: `linear-gradient(135deg, ${colour.color}, #1d1a1a)` }}
        />
      )}
      <div className={`flex flex-col gap-4 px-5 pb-5 ${minimal ? "pt-5" : ""}`}>
        <div className={`flex flex-wrap justify-between gap-3 ${minimal ? "items-center" : "-mt-9 items-end"}`}>
          <ProfileFace name={name} url={avatarUrl} colour={colour.color} minimal={minimal} />
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight break-words">{name}</h1>
          {headline && <p className="text-secondary break-words">{headline}</p>}
          <p className="flex flex-wrap items-center gap-2 text-14 text-secondary">
            {handle ? <span>@{handle}</span> : <span>No handle yet</span>}
            {status}
          </p>
          {facts.length > 0 && <p className="text-14 text-secondary break-words">{facts.join(" · ")}</p>}
        </div>
        {bio && <p className="max-w-prose whitespace-pre-line break-words">{bio}</p>}
        {links.length > 0 && (
          <ul className="grid gap-2 @md:grid-cols-2">
            {links.map((link, index) => (
              <li key={`${index}-${link.url}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className={
                    bold
                      ? "flex items-center justify-between gap-2 rounded-full px-4 py-2.5 text-14 font-medium break-all text-on-color focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
                      : "flex items-center justify-between gap-2 rounded-lg border bg-surface-1 px-3 py-2.5 text-14 font-medium break-all hover:bg-layer-2 focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
                  }
                  style={bold ? { background: colour.color } : undefined}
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

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-24 font-semibold tabular-nums">{value}</span>
      <span className="text-12 text-secondary">{label}</span>
    </div>
  );
}

function shade(count: number): string {
  if (count === 0) return "bg-layer-2";
  if (count === 1) return "bg-accent-primary/30";
  if (count === 2) return "bg-accent-primary/55";
  if (count <= 4) return "bg-accent-primary/80";
  return "bg-accent-primary";
}

function MiniHeatmap({ today, days }: { today: string; days: readonly { date: string; count: number }[] }) {
  const total = days.filter((day) => day.date <= today).reduce((sum, day) => sum + day.count, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="max-w-full overflow-x-auto">
        <div
          className="inline-grid w-max grid-flow-col gap-[3px]"
          style={{ gridTemplateRows: "repeat(7, 0.625rem)" }}
          role="img"
          aria-label={`${total} ${total === 1 ? "item" : "items"} finished or moved forward in the last 26 weeks`}
        >
          {days.map((day) => (
            <span
              key={day.date}
              className={cn("size-2.5 rounded-[2px]", day.date > today ? "bg-transparent" : shade(day.count))}
            />
          ))}
        </div>
      </div>
      <p className="text-12 text-secondary">
        {total} {total === 1 ? "item" : "items"} in the last 26 weeks
      </p>
    </div>
  );
}

function BlockBody({ block }: { block: ProfileBlockData }) {
  switch (block.key) {
    case "badges": {
      if (block.held.length === 0) return <p className="text-14 text-secondary">No badges yet.</p>;
      const pinned = new Set(block.pinned.map((badge) => badge.code));
      return (
        <div className="flex flex-wrap gap-2">
          {[...block.pinned, ...block.held.filter((badge) => !pinned.has(badge.code))].map((badge) => (
            <BadgeChip key={badge.code} badge={badge} />
          ))}
        </div>
      );
    }
    case "streak":
      return (
        <div className="flex gap-8">
          <Stat value={block.current} label={block.current === 1 ? "day, current" : "days, current"} />
          <Stat value={block.best} label="best" />
        </div>
      );
    case "xp":
      return (
        <div className="flex gap-8">
          <Stat value={block.flange_class} label="flange class" />
          <Stat
            value={block.season_xp.toLocaleString("en-US")}
            label={`XP in ${MONTH.format(new Date(`${block.season}-01T00:00:00Z`))}`}
          />
        </div>
      );
    case "heatmap":
      return <MiniHeatmap today={block.today} days={block.days} />;
    case "email":
      return (
        <a href={`mailto:${block.address}`} className="text-14 break-all text-accent-primary hover:underline">
          {block.address}
        </a>
      );
    case "department": {
      const parts = [
        ...(block.division ? [`${block.division.emoji ? `${block.division.emoji} ` : ""}${block.division.name}`] : []),
        ...block.departments,
      ];
      return <p className="text-14">{parts.length > 0 ? parts.join(" · ") : "Not placed yet."}</p>;
    }
  }
}

/** The blocks in the owner's order. `showSwitches` marks which ones also show on the public page. */
export function ProfileBlocks({ blocks, showSwitches }: { blocks: ProfileView["blocks"]; showSwitches: boolean }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @xl:grid-cols-2">
        {blocks.map((block) => (
          <section
            key={block.key}
            className={cn("rounded-xl border bg-layer-1 p-5", block.key === "heatmap" && "@xl:col-span-2")}
            aria-labelledby={`block-${block.key}`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={`block-${block.key}`} className="text-14 font-semibold">
                {PROFILE_BLOCK_LABEL[block.key]}
              </h2>
              {showSwitches && (
                <span className="text-12 text-secondary">{block.on ? "Public" : "Colleagues only"}</span>
              )}
            </div>
            <BlockBody block={block} />
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * The whole card: header and blocks. The editor's preview, your profile and a colleague's page all
 * render through this, so what you preview is what gets shown.
 */
export function ProfileCard({
  view,
  status,
  actions,
  showSwitches = false,
}: {
  view: ProfileView;
  status?: ReactNode;
  actions?: ReactNode;
  showSwitches?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ProfileHeader
        name={view.name}
        avatarUrl={view.avatar_url}
        handle={view.handle}
        headline={view.headline}
        bio={view.bio}
        links={view.links}
        accent={view.accent}
        layout={view.layout}
        status={status}
        actions={actions}
      />
      <ProfileBlocks blocks={view.blocks} showSwitches={showSwitches} />
    </div>
  );
}
