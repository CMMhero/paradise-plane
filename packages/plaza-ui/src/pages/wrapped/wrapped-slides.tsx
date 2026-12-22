import { PERSONAS, type SpaceWorkYear, type WrappedStats } from "@plaza/contracts";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { RARITY_INFO } from "../../components/cards/card-model";
import { CARD_BY_ID, SERIES_TOTAL } from "../../components/cards/catalog";
import { TcgCard } from "../../components/cards/tcg-card";
import { Hint } from "../../components/ui/tooltip";
import { CountUp } from "./count-up";
import {
  dayLabel,
  durationLabel,
  formatNumber,
  minutesLabel,
  monthName,
  monthShort,
  percent,
  statSections,
  topStats,
  weekdayName,
  type SlideKind,
} from "./slides";

/** What a slide can ask of the stage: sounds (no-ops while muted) and confetti. */
export type SlideFx = {
  sound: (kind: "tick" | "chime" | "rise" | "thump") => void;
  confetti: (colors: readonly string[], count?: number) => void;
};

export type SlideProps = { stats: WrappedStats; reduced: boolean; fx: SlideFx };

/** A staggered entrance: `i` steps of 140 ms. */
const delay = (i: number): CSSProperties => ({ ["--d" as string]: `${i * 140}ms` });

function In({
  i = 0,
  as: Tag = "div",
  className = "",
  children,
  "aria-hidden": hidden,
}: {
  i?: number;
  as?: "div" | "p" | "h2" | "h1";
  className?: string;
  children: ReactNode;
  "aria-hidden"?: boolean;
}) {
  return (
    <Tag className={`wr-in ${className}`} style={delay(i)} aria-hidden={hidden}>
      {children}
    </Tag>
  );
}

const firstName = (name: string) => name.split(/\s+/)[0] || name;

function Intro({ stats }: SlideProps) {
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Plaza Wrapped
      </In>
      <In i={1} as="h1" className="wr-mega">
        Your <span className="wr-grad">{stats.year}</span>
        <br />
        at Paradise
      </In>
      <In i={3} as="p" className="wr-lead">
        Hi {firstName(stats.person.name)}. Here's how your year went, one slide at a time.
      </In>
      <In i={5} className="wr-hint">
        Tap to continue
      </In>
    </div>
  );
}

function Xp({ stats, reduced, fx }: SlideProps) {
  const parts = [
    { label: "Work", value: stats.xp.work, color: "var(--wr-a)" },
    { label: "Achievements", value: stats.xp.achievements, color: "var(--wr-b)" },
    { label: "Games", value: stats.xp.games, color: "var(--wr-c)" },
  ].filter((p) => p.value > 0);
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        This year you earned
      </In>
      <In i={1} className="wr-huge">
        <CountUp value={stats.xp.total} reduced={reduced} delay={300} onDone={() => fx.sound("chime")} />
      </In>
      <In i={2} className="wr-unit">
        level XP
      </In>
      <In i={4} className="wr-split" aria-hidden>
        {parts.map((p) => (
          <span key={p.label} style={{ flexGrow: Math.max(1, p.value), background: p.color }} />
        ))}
      </In>
      <In i={5} className="wr-chips">
        {parts.map((p) => (
          <span key={p.label} className="wr-chip">
            <i style={{ background: p.color }} /> {p.label} {formatNumber(p.value)}
          </span>
        ))}
      </In>
    </div>
  );
}

function Level({ stats, reduced }: SlideProps) {
  const { reached, previous_year: previous } = stats.level;
  const fill = Math.min(1, reached / Math.max(reached + 3, 12));
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        You climbed from level 1 to
      </In>
      <div className="wr-climb">
        <div className="wr-climb-bar" aria-hidden>
          <span style={{ ["--fill" as string]: String(fill) }} />
        </div>
        <In i={1} className="wr-huge">
          <CountUp value={reached} reduced={reduced} ms={1800} delay={400} />
        </In>
      </div>
      <In i={3} as="p" className="wr-lead">
        {previous === null
          ? "Your first year on the Plaza level ladder."
          : reached > previous
            ? `Last year you reached level ${previous}. You beat it.`
            : `Last year you reached level ${previous}.`}
      </In>
    </div>
  );
}

/** The Space work, or null (no work slides are built then, so a slide never sees null in practice). */
const workOf = (stats: WrappedStats): SpaceWorkYear | null => stats.space_work;

type WorkUnit = SpaceWorkYear["organization"]["departments"][number];

function UnitPanel({ label, name, unit, i }: { label: string; name: string; unit: WorkUnit; i: number }) {
  return (
    <In i={i} className="wr-panel">
      <small>{label}</small>
      <b className="wr-clamp">{name}</b>
      <span>
        {unit.my_completed > 0
          ? `You finished ${formatNumber(unit.my_completed)} of ${formatNumber(unit.completed_items)} items${unit.share !== null ? ` (${percent(unit.share)})` : ""}`
          : unit.completed_items > 0
            ? `${formatNumber(unit.completed_items)} items finished here this year`
            : "No finished items here yet"}
        {unit.rank ? ` · #${unit.rank} of ${unit.of}` : ""}
      </span>
    </In>
  );
}

function Org({ stats }: SlideProps) {
  const work = workOf(stats);
  if (!work) return null;
  const { division, departments } = work.organization;
  const shown = departments.slice(0, 3);
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Where you work
      </In>
      <In i={1} as="h2" className="wr-big wr-clamp">
        {division ? `${division.emoji ? `${division.emoji} ` : ""}${division.nama}` : shown[0]!.nama}
      </In>
      {division && (
        <UnitPanel
          i={2}
          label="Your division"
          name={division.nama}
          unit={{ ...division, level: null, project_id: null }}
        />
      )}
      {shown.map((d, i) => (
        <UnitPanel key={d.id} i={3 + i} label="Your department" name={d.nama} unit={d} />
      ))}
    </div>
  );
}

const STATUS_ROWS = [
  { key: "backlog", label: "Backlog", color: "#94a3b8" },
  { key: "unstarted", label: "To do", color: "#38bdf8" },
  { key: "started", label: "In progress", color: "#facc15" },
  { key: "completed", label: "Done", color: "#4ade80" },
  { key: "cancelled", label: "Cancelled", color: "#fb7185" },
] as const;

function Work({ stats, reduced }: SlideProps) {
  const work = workOf(stats);
  if (!work) return null;
  const { items } = work;
  const max = Math.max(1, ...STATUS_ROWS.map((r) => items.by_state_group[r.key]));
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Your work items
      </In>
      <In i={1} className="wr-chips">
        <span className="wr-chip">Created {formatNumber(items.created)}</span>
        <span className="wr-chip">Assigned {formatNumber(items.assigned)}</span>
        <span className="wr-chip">
          Completed <CountUp value={items.completed} reduced={reduced} delay={300} />
        </span>
      </In>
      <In i={2} as="p" className="wr-lead">
        Where the {formatNumber(items.assigned)} items you were given stand today
      </In>
      <ul className="wr-status" role="img" aria-label="Your assigned work items by status">
        {STATUS_ROWS.map((row, i) => (
          <li key={row.key} className="wr-in" style={delay(3 + i)}>
            <span>{row.label}</span>
            <span className="wr-rung">
              <span style={{ ["--w" as string]: String(items.by_state_group[row.key] / max), background: row.color }} />
            </span>
            <b>{formatNumber(items.by_state_group[row.key])}</b>
          </li>
        ))}
      </ul>
      {items.on_time.rate !== null && (
        <In i={8} className="wr-chips">
          <span className="wr-chip">{percent(items.on_time.rate)} finished on time</span>
        </In>
      )}
    </div>
  );
}

function Bookends({ stats }: SlideProps) {
  const items = workOf(stats)?.items;
  if (!items) return null;
  const tiles = [
    items.first_created && {
      label: "First item of the year",
      name: items.first_created.name,
      note: `${items.first_created.ref} · ${dayLabel(items.first_created.at.slice(0, 10))}`,
    },
    items.last_created && {
      label: "Latest item",
      name: items.last_created.name,
      note: `${items.last_created.ref} · ${dayLabel(items.last_created.at.slice(0, 10))}`,
    },
    items.fastest && {
      label: "Fastest finish",
      name: items.fastest.name,
      note: `${items.fastest.ref} · ${durationLabel(items.fastest.seconds)}`,
    },
    items.longest && {
      label: "Longest haul",
      name: items.longest.name,
      note: `${items.longest.ref} · ${durationLabel(items.longest.seconds)}`,
    },
  ].filter((t): t is { label: string; name: string; note: string } => Boolean(t));
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Bookends of your year
      </In>
      {tiles.map((t, i) => (
        <In key={t.label} i={1 + i} className="wr-panel">
          <small>{t.label}</small>
          <b className="wr-clamp">{t.name}</b>
          <span>{t.note}</span>
        </In>
      ))}
    </div>
  );
}

function Approvals({ stats, reduced }: SlideProps) {
  const approvals = workOf(stats)?.approvals;
  if (!approvals) return null;
  const { requested, decided } = approvals;
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Approvals
      </In>
      {requested.total > 0 && (
        <>
          <In i={1} className="wr-huge">
            <CountUp value={requested.total} reduced={reduced} delay={300} />
          </In>
          <In i={2} className="wr-unit">
            times you asked for a sign-off
          </In>
          <In i={3} className="wr-chips">
            <span className="wr-chip">✅ {formatNumber(requested.approved)} approved</span>
            {requested.rejected > 0 && <span className="wr-chip">↩️ {formatNumber(requested.rejected)} sent back</span>}
            {requested.pending > 0 && <span className="wr-chip">⏳ {formatNumber(requested.pending)} waiting</span>}
          </In>
        </>
      )}
      {decided.total > 0 && (
        <In i={4} className="wr-panel">
          <small>Decisions you made</small>
          <b>{formatNumber(decided.total)}</b>
          <span>
            {formatNumber(decided.approved)} approved · {formatNumber(decided.rejected)} sent back
            {decided.avg_hours !== null && ` · answered in ${durationLabel(decided.avg_hours * 3600)} on average`}
          </span>
        </In>
      )}
    </div>
  );
}

function Rhythm({ stats, reduced }: SlideProps) {
  const rhythm = workOf(stats)?.rhythm;
  if (!rhythm) return null;
  const max = Math.max(1, ...rhythm.by_weekday);
  const top = rhythm.busiest_weekday;
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Days you showed up in Space
      </In>
      <In i={1} className="wr-huge">
        <CountUp value={rhythm.active_days} reduced={reduced} delay={300} />
      </In>
      <div
        className="wr-bars wr-bars-week"
        role="img"
        aria-label={`Activity per weekday${top ? `, highest on ${weekdayName(top)}` : ""}`}
      >
        {rhythm.by_weekday.map((n, i) => (
          <div key={i} className="wr-bar" data-top={i + 1 === top || undefined}>
            <span style={{ ["--h" as string]: String(n / max), ["--d" as string]: `${300 + i * 80}ms` }} />
            <small>{weekdayName(i + 1).slice(0, 3)}</small>
          </div>
        ))}
      </div>
      <In i={6} className="wr-chips">
        <span className="wr-chip">{rhythm.longest_streak} office days in a row</span>
        {top && <span className="wr-chip">{weekdayName(top)}s were your day</span>}
        {rhythm.busiest_month && <span className="wr-chip">{monthName(rhythm.busiest_month)} was busiest</span>}
      </In>
    </div>
  );
}

function Plaza({ stats }: SlideProps) {
  const { lobby, focus, photos, cards, games } = stats;
  const tiles = [
    { label: "Days in the lobby", value: formatNumber(lobby.days_active), show: lobby.days_active > 0 },
    { label: "Rooms found", value: formatNumber(lobby.rooms), show: lobby.rooms > 0 },
    { label: "Emotes tried", value: formatNumber(lobby.emotes_tried), show: lobby.emotes_tried > 0 },
    { label: "Mini golf rounds", value: formatNumber(lobby.golf_rounds), show: lobby.golf_rounds > 0 },
    { label: "Holes in one", value: formatNumber(lobby.golf_aces), show: lobby.golf_aces > 0 },
    { label: "Focus blocks", value: formatNumber(focus.blocks), show: focus.blocks > 0 },
    { label: "Photos taken", value: formatNumber(photos.taken), show: photos.taken > 0 },
    {
      label: "Daily games won",
      value: `${formatNumber(games.won)}/${formatNumber(games.played)}`,
      show: games.played > 0,
    },
    {
      label: "Cards held",
      value: `${cards.owned_unique}/${cards.series_size}`,
      show: cards.owned_unique > 0 && cards.series_size > 0,
    },
    { label: "Radio stations", value: formatNumber(lobby.stations), show: lobby.stations > 0 },
  ].filter((t) => t.show);
  const rarest = cards.rarest_owned ? CARD_BY_ID.get(cards.rarest_owned.card_id) : undefined;
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Around the Plaza
      </In>
      <dl className="wr-tiles">
        {tiles.slice(0, 8).map((t, i) => (
          <In key={t.label} i={1 + i} className="wr-tile">
            <dd>{t.value}</dd>
            <dt>{t.label}</dt>
          </In>
        ))}
      </dl>
      <In i={9} className="wr-chips">
        {lobby.all_time.lobby_minutes > 0 && (
          <span className="wr-chip">{minutesLabel(lobby.all_time.lobby_minutes)} in the lobby so far</span>
        )}
        {rarest && cards.rarest_owned && (
          <span className="wr-chip">
            Rarest card: {RARITY_INFO[cards.rarest_owned.rarity].label} {rarest.name}
          </span>
        )}
        {cards.favourite_collection && <span className="wr-chip">Favourite: {cards.favourite_collection.name}</span>}
      </In>
    </div>
  );
}

function AllStats({ stats }: SlideProps) {
  const sections = statSections(stats).filter((section) => section.rows.length > 0);
  return (
    <div className="wr-center wr-all">
      <In i={0} className="wr-kicker">
        Your {stats.year}, all in one place
      </In>
      {sections.map((section, s) => (
        <In key={section.title} i={1 + s} className="wr-all-section">
          <h3>{section.title}</h3>
          <dl className="wr-all-grid">
            {section.rows.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        </In>
      ))}
    </div>
  );
}

function Items({ stats, reduced }: SlideProps) {
  const heaviest = stats.work.heaviest;
  const drops = Math.min(14, Math.max(3, Math.round(Math.log2(stats.work.items + 1) * 2.4)));
  return (
    <div className="wr-center">
      <div className="wr-rain" aria-hidden>
        {Array.from({ length: drops }, (_, i) => (
          <span
            key={i}
            style={{
              ["--x" as string]: `${(i * 37) % 92}%`,
              ["--d" as string]: `${i * 110}ms`,
              ["--r" as string]: `${((i * 53) % 30) - 15}deg`,
            }}
          />
        ))}
      </div>
      <In i={0} className="wr-kicker">
        Work items finished
      </In>
      <In i={1} className="wr-huge">
        <CountUp value={stats.work.items} reduced={reduced} delay={300} />
      </In>
      {heaviest && (
        <In i={4} className="wr-panel">
          <small>Your heaviest</small>
          <b className="wr-clamp">{heaviest.name}</b>
          <span>
            {heaviest.ref && `${heaviest.ref} · `}
            {formatNumber(heaviest.xp)} XP · {dayLabel(heaviest.day)}
          </span>
        </In>
      )}
    </div>
  );
}

function Months({ stats }: SlideProps) {
  const max = Math.max(1, ...stats.months.map((m) => m.xp));
  const busiest = stats.work.busiest_month;
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Your busiest month
      </In>
      <In i={1} as="h2" className="wr-big">
        {monthName(busiest) || "All year"}
      </In>
      <div className="wr-bars" role="img" aria-label={`Level XP per month, highest in ${monthName(busiest)}`}>
        {stats.months.map((m, i) => (
          <div key={m.month} className="wr-bar" data-top={m.month === busiest || undefined}>
            <span style={{ ["--h" as string]: String(m.xp / max), ["--d" as string]: `${300 + i * 60}ms` }} />
            <small>{monthShort(m.month)[0]}</small>
          </div>
        ))}
      </div>
      <In i={6} className="wr-chips">
        {stats.work.best_day && (
          <span className="wr-chip">
            Best day {dayLabel(stats.work.best_day.day)} · {formatNumber(stats.work.best_day.xp)} XP
          </span>
        )}
        {stats.work.busiest_weekday && (
          <span className="wr-chip">{weekdayName(stats.work.busiest_weekday)}s were your day</span>
        )}
      </In>
    </div>
  );
}

function Streak({ stats, reduced }: SlideProps) {
  return (
    <div className="wr-center">
      <In i={0} className="wr-flame" aria-hidden>
        <span />
        <span />
        <span />
      </In>
      <In i={1} className="wr-kicker">
        Longest streak
      </In>
      <In i={2} className="wr-huge">
        <CountUp value={stats.streak.longest} reduced={reduced} delay={300} />
      </In>
      <In i={3} className="wr-unit">
        office days in a row
      </In>
      <In i={5} className="wr-chips">
        <span className="wr-chip">{formatNumber(stats.streak.days_active)} days active</span>
        {stats.work.on_time_rate !== null && (
          <span className="wr-chip">{percent(stats.work.on_time_rate)} on time</span>
        )}
      </In>
    </div>
  );
}

/** Badge positions on a loose spiral: a constellation, the same every time. */
const spot = (i: number, n: number) => {
  const angle = i * 2.399963;
  const r = 18 + 30 * Math.sqrt((i + 0.5) / Math.max(1, n));
  return { left: `${50 + r * Math.cos(angle)}%`, top: `${50 + r * Math.sin(angle) * 0.82}%` };
};

function Badges({ stats, fx }: SlideProps) {
  const badges = stats.achievements.badges.slice(-14);
  const rarest = stats.achievements.rarest;
  useEffect(() => {
    const id = setTimeout(() => fx.sound("tick"), 500);
    return () => clearTimeout(id);
  }, [fx]);
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Achievements earned
      </In>
      <In i={1} as="h2" className="wr-big">
        {formatNumber(stats.achievements.earned)}
      </In>
      <div className="wr-sky" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            points={badges
              .map((_, i) => {
                const p = spot(i, badges.length);
                return `${parseFloat(p.left)},${parseFloat(p.top)}`;
              })
              .join(" ")}
          />
        </svg>
        {badges.map((b, i) => (
          <Hint key={`${b.code}:${b.tier}`} label={b.name}>
            <span
              className="wr-star"
              style={{ ...spot(i, badges.length), ["--d" as string]: `${400 + i * 90}ms` }}
              role="img"
              aria-label={b.name}
            >
              {b.emoji}
            </span>
          </Hint>
        ))}
      </div>
      {rarest && (
        <In i={5} className="wr-panel">
          <small>Your rarest</small>
          <b>
            {rarest.emoji} {rarest.name}
          </b>
          <span>Only {percent(Math.max(rarest.share, 0.01))} of people have it</span>
        </In>
      )}
    </div>
  );
}

function Cards({ stats, fx }: SlideProps) {
  const pull = stats.cards.best_pull;
  const card = pull ? CARD_BY_ID.get(pull.card_id) : undefined;
  useEffect(() => {
    const id = setTimeout(() => fx.sound("rise"), 300);
    return () => clearTimeout(id);
  }, [fx]);
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Your best pull
      </In>
      {card && pull ? (
        <div className="wr-card-wrap wr-in" style={delay(1)}>
          <div className="wr-card-glow" style={{ ["--glow" as string]: RARITY_INFO[pull.rarity].color }} aria-hidden />
          <TcgCard
            card={card}
            rarity={pull.rarity}
            finish={pull.finish}
            serial={pull.serial}
            total={SERIES_TOTAL}
            interactive={false}
            className="wr-card"
          />
        </div>
      ) : null}
      <In i={3} as="p" className="wr-lead">
        {RARITY_INFO[pull?.rarity ?? "common"].label} {card ? `· ${card.name}` : ""}
      </In>
      <In i={4} className="wr-chips">
        <span className="wr-chip">{formatNumber(stats.cards.packs_opened)} packs opened</span>
        <span className="wr-chip">{formatNumber(stats.cards.new_cards)} new cards</span>
        <span className="wr-chip">{percent(stats.cards.completion)} of the book</span>
      </In>
    </div>
  );
}

function Rank({ stats }: SlideProps) {
  const quarters = stats.quarters;
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Season by season
      </In>
      {stats.percentile && (
        <In i={1} as="h2" className="wr-big">
          Top <span className="wr-grad">{stats.percentile.top}%</span>
        </In>
      )}
      <ol className="wr-ladder">
        {quarters.map((q, i) => (
          <li key={q.season} className="wr-in" style={delay(2 + i)}>
            <b>Q{q.season.slice(-1)}</b>
            <span className="wr-rung">
              <span
                style={{ ["--w" as string]: String(q.rank && q.of ? 1 - (q.rank - 1) / Math.max(1, q.of) : 0.04) }}
              />
            </span>
            <span>{q.rank ? `#${q.rank} of ${q.of}` : "–"}</span>
            <small>Class {q.flange_class}</small>
          </li>
        ))}
      </ol>
      {stats.cards.trophies.length > 0 && (
        <In i={7} className="wr-chips">
          <span className="wr-chip">
            🏆 {stats.cards.trophies.length} season {stats.cards.trophies.length === 1 ? "trophy" : "trophies"}
          </span>
        </In>
      )}
    </div>
  );
}

function Persona({ stats, fx }: SlideProps) {
  const persona = PERSONAS[stats.persona];
  useEffect(() => {
    fx.sound("rise");
    const id = setTimeout(() => {
      fx.sound("thump");
      fx.confetti(["#f43f5e", "#fbbf24", "#d946ef", "#22d3ee", "#ffffff"], 160);
    }, 1100);
    return () => clearTimeout(id);
  }, [fx]);
  return (
    <div className="wr-center">
      <In i={0} className="wr-kicker">
        Your {stats.year} persona
      </In>
      <div className="wr-persona-emoji wr-in" style={delay(4)} aria-hidden>
        {persona.emoji}
      </div>
      <In i={6} as="h1" className="wr-mega wr-persona">
        {persona.title}
      </In>
      <In i={8} as="p" className="wr-lead">
        {persona.blurb}
      </In>
    </div>
  );
}

function Player({ stats, fx }: SlideProps) {
  const { is_winner: winner, winners } = stats.player_of_year;
  useEffect(() => {
    if (!winner) return;
    const id = setTimeout(() => fx.confetti(["#f59e0b", "#fde047", "#ffffff"], 200), 600);
    return () => clearTimeout(id);
  }, [fx, winner]);
  const names = winners.map((w) => w.name);
  return (
    <div className="wr-center">
      <In i={0} className="wr-trophy" aria-hidden>
        🏆
      </In>
      <In i={1} className="wr-kicker">
        Player of the Year {stats.year}
      </In>
      <In i={2} as="h2" className="wr-big">
        {winner ? (winners.length > 1 ? "You share it!" : "It's you!") : names.join(" & ")}
      </In>
      <In i={4} as="p" className="wr-lead">
        {winner
          ? winners.length > 1
            ? `Tied with ${names.filter((n) => n !== stats.person.name).join(" & ")} at ${formatNumber(winners[0]!.xp)} level XP.`
            : `The most level XP of anyone at Paradise: ${formatNumber(winners[0]!.xp)}.`
          : `${formatNumber(winners[0]?.xp ?? 0)} level XP. Next year, the cup could be yours.`}
      </In>
    </div>
  );
}

export function SummaryCard({ stats }: { stats: WrappedStats }) {
  const persona = PERSONAS[stats.persona];
  return (
    <div className="wr-summary">
      <div className="wr-summary-head">
        <span>PLAZA WRAPPED</span>
        <b>{stats.year}</b>
      </div>
      <div className="wr-summary-name wr-clamp">{stats.person.name}</div>
      <div className="wr-summary-persona">
        {persona.emoji} {persona.title}
      </div>
      <div className="wr-summary-level">
        <span>Level</span>
        <b>{stats.level.reached}</b>
      </div>
      <dl className="wr-summary-grid">
        {topStats(stats).map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Outro({ stats, actions }: SlideProps & { actions?: ReactNode }) {
  return (
    <div className="wr-center wr-outro">
      <In i={0} className="wr-kicker">
        That was your {stats.year}
      </In>
      <div className="wr-in" style={delay(1)}>
        <SummaryCard stats={stats} />
      </div>
      {actions && (
        <div className="wr-in wr-actions" style={delay(3)}>
          {actions}
        </div>
      )}
    </div>
  );
}

const SLIDES: Record<Exclude<SlideKind, "outro">, (props: SlideProps) => ReactNode> = {
  intro: Intro,
  xp: Xp,
  level: Level,
  org: Org,
  work: Work,
  bookends: Bookends,
  approvals: Approvals,
  rhythm: Rhythm,
  items: Items,
  months: Months,
  streak: Streak,
  badges: Badges,
  cards: Cards,
  plaza: Plaza,
  rank: Rank,
  persona: Persona,
  player: Player,
  all: AllStats,
};

export function SlideBody({ kind, actions, ...props }: SlideProps & { kind: SlideKind; actions?: ReactNode }) {
  if (kind === "outro") return <Outro {...props} actions={actions} />;
  const Slide = SLIDES[kind];
  return <Slide {...props} />;
}
