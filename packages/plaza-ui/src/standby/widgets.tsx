import {
  WIDGETS,
  cutoffState,
  type AnnouncementsData,
  type KanbanData,
  type KanbanGroup,
  type StatsData,
  type Surface,
  type BrandData,
  type CalendarData,
  type FeedData,
  type FeedKey,
  type IssuePriority,
  type TasksData,
  type WeatherData,
  type WidgetKey,
} from "@plaza/contracts";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  CloudSunRain,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { z } from "zod";
import { usePlazaLocation } from "../plaza-context";
import { clockText, localDate, pad2 } from "./lib";
import { RadioWidget } from "./radio-widget";

type Def<K extends WidgetKey> = (typeof WIDGETS)[K];

/** Widgets drawn from a feed or from the screen alone. Session widgets live in `plaza-widgets.tsx`; the host draws its own. */
export type LiveWidgetKey = {
  [K in WidgetKey]: Def<K>["source"] extends { kind: "session" } | { kind: "host" } ? never : K;
}[WidgetKey];

type DataOf<K extends WidgetKey> = Def<K>["source"] extends { kind: "server"; feed: infer F extends FeedKey }
  ? FeedData<F>
  : undefined;

export type RendererProps<K extends WidgetKey> = {
  options: z.infer<Def<K>["options"]>;
  data: DataOf<K>;
  now: Date;
  w: number;
  h: number;
  surface: Surface;
};

const PRIORITY_COLOR: Record<IssuePriority, string> = {
  urgent: "var(--s-danger)",
  high: "var(--s-warn)",
  medium: "var(--s-blue)",
  low: "var(--s-green)",
  none: "var(--s-fg2)",
};

/** WMO weather codes, grouped the way Open-Meteo documents them. The lobby maps the same groups (docs/weather.md). */
function weatherLook(code: number, isDay = true): { icon: LucideIcon; label: string } {
  if (code === 0) return { icon: isDay ? Sun : Moon, label: "Clear" };
  if (code <= 2) return { icon: isDay ? CloudSun : CloudMoon, label: "Partly cloudy" };
  if (code === 3) return { icon: Cloud, label: "Cloudy" };
  if (code <= 48) return { icon: CloudFog, label: "Fog" };
  if (code <= 57) return { icon: CloudDrizzle, label: "Drizzle" };
  if (code <= 67) return { icon: CloudRain, label: "Rain" };
  if (code <= 77) return { icon: CloudSnow, label: "Snow" };
  if (code <= 82) return { icon: CloudSunRain, label: "Showers" };
  if (code <= 86) return { icon: CloudSnow, label: "Snow" };
  return { icon: CloudLightning, label: "Thunderstorm" };
}

/** The digits scale with the tile (`--tw`, `--th` in standby.css), so it reads at every size from 1x1 to 4x4. */
function Clock({ options, now, w }: RendererProps<"clock">) {
  return (
    <div className="sb-tile sb-clock" data-w={w} data-seconds={options.seconds || undefined}>
      <div className="t">{clockText(now, options.seconds)}</div>
      {options.date && (
        <div className="d">{now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}</div>
      )}
    </div>
  );
}

/** The workspace logo; the mark stands in until it loads and whenever the image fails (dead URL, signed link expired). */
export function Logo({ data }: { data: BrandData }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <div className="sb-tile sb-logo">
      {data.logo_url && failed !== data.logo_url ? (
        <img src={data.logo_url} alt={data.name} onError={() => setFailed(data.logo_url)} />
      ) : (
        <div className="mark">
          <span className="pp" aria-hidden>
            P
          </span>
          <div>
            <b>{data.name.toUpperCase()}</b>
            <small>{data.tagline}</small>
          </div>
        </div>
      )}
    </div>
  );
}

/** At 1x1 the count and the next item; larger, the items that fit, measured after layout, and the rest counted. */
function Tasks({ data, w, h }: { data: TasksData; w: number; h: number }) {
  if (w === 1 && h === 1) {
    const next = data.issues[0];
    return (
      <div className="sb-tile sb-tasks" data-compact>
        <span className="sb-lbl">My tasks</span>
        <span className="sb-big">{data.total}</span>
        <span className="sb-muted sb-clip">{next ? next.name : "Nothing open"}</span>
      </div>
    );
  }
  return <TaskList data={data} />;
}

function TaskList({ data }: { data: TasksData }) {
  const list = useRef<HTMLUListElement>(null);
  const [fits, setFits] = useState(data.issues.length);
  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const measure = () => {
      const bottom = ul.getBoundingClientRect().bottom;
      const items = [...ul.children].filter((li) => li.getBoundingClientRect().bottom <= bottom + 1);
      setFits(items.length);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ul);
    return () => observer.disconnect();
  }, [data.issues.length]);
  const more = data.total - Math.min(fits, data.issues.length);

  return (
    <div className="sb-tile sb-tasks">
      <span className="sb-lbl">My tasks · {data.total} open</span>
      {data.issues.length === 0 ? (
        <p className="sb-muted">Nothing open. Enjoy it.</p>
      ) : (
        <ul ref={list}>
          {data.issues.map((issue, i) => (
            <li key={issue.ref} style={i < fits ? undefined : { visibility: "hidden" }}>
              <i style={{ background: PRIORITY_COLOR[issue.priority] }} />
              <span>{issue.name}</span>
              <em>{issue.ref}</em>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <span className="sb-more">+{more} more in Space</span>}
    </div>
  );
}

/** At 1x1 today's date and what is due this month; one row tall, this week; larger, the month. */
function Calendar({ data, now, w, h }: { data: CalendarData; now: Date; w: number; h: number }) {
  if (w === 1 && h === 1) {
    const month = localDate(now).slice(0, 7);
    const due = data.due.filter((d) => d.date.startsWith(month)).reduce((n, d) => n + d.count, 0);
    const holiday = data.holidays.find((d) => d.date >= localDate(now));
    return (
      <div className="sb-tile sb-cal" data-compact>
        <span className="sb-lbl">{now.toLocaleDateString("en-GB", { weekday: "long" })}</span>
        <span className="sb-day">{now.getDate()}</span>
        <span className="sb-muted sb-clip">
          {due > 0
            ? `${due} due in ${now.toLocaleDateString("en-GB", { month: "long" })}`
            : holiday
              ? holiday.name
              : now.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
        </span>
      </div>
    );
  }
  if (h === 1) return <Week data={data} now={now} />;
  return <Month data={data} now={now} />;
}

/** The days of this week, Monday first: a month doesn't fit one row, a week does. */
function Week({ data, now }: { data: CalendarData; now: Date }) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const days = Array.from(
    { length: 7 },
    (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
  const due = new Set(data.due.map((d) => d.date));
  const holidays = new Set(data.holidays.map((d) => d.date));
  const today = localDate(now);
  return (
    <div className="sb-tile sb-cal" data-week>
      <span className="sb-lbl">{now.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
      <table>
        <thead>
          <tr>
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <th key={i}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {days.map((day, j) => {
              const date = localDate(day);
              const classes = [
                date === today && "today",
                due.has(date) && "due",
                (holidays.has(date) || j === 6) && "hol",
              ].filter(Boolean);
              return (
                <td key={date} className={classes.join(" ")}>
                  <span>{day.getDate()}</span>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Month({ data, now }: { data: CalendarData; now: Date }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const due = new Set(data.due.map((d) => d.date));
  const holidays = new Set(data.holidays.map((d) => d.date));
  const today = localDate(now);
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <div className="sb-tile sb-cal">
      <span className="sb-lbl">{now.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
      <table>
        <thead>
          <tr>
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <th key={i}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => {
                if (day === null) return <td key={j} />;
                const date = `${year}-${pad2(month + 1)}-${pad2(day)}`;
                const classes = [
                  date === today && "today",
                  due.has(date) && "due",
                  (holidays.has(date) || j === 6) && "hol",
                ].filter(Boolean);
                return (
                  <td key={j} className={classes.join(" ")}>
                    <span>{day}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Weather({ data, w, h }: { data: WeatherData; w: number; h: number }) {
  const now = weatherLook(data.code, data.is_day);
  const rain = data.hours.find((hour) => (hour.precipitation_probability ?? 0) >= 60);
  return (
    <div className="sb-tile sb-weather">
      <span className="sb-lbl">{data.label}</span>
      <div className="big">
        <span className="ic" aria-hidden>
          <now.icon strokeWidth={1.8} />
        </span>
        <b>{Math.round(data.temperature)}°</b>
      </div>
      <span className="sb-muted">
        {now.label}
        {rain ? ` · rain likely from ${rain.time.slice(11, 16)}` : ""}
      </span>
      {(w > 1 || h > 1) && (
        <div className="hrs">
          {data.hours
            .filter((_, i) => i > 0 && i % 2 === 1)
            .slice(0, 4)
            .map((hour) => {
              const { icon: Icon, label } = weatherLook(hour.code);
              return (
                <span key={hour.time}>
                  {hour.time.slice(11, 13)}
                  <br />
                  <Icon aria-label={label} /> {Math.round(hour.temperature)}°
                </span>
              );
            })}
        </div>
      )}
    </div>
  );
}

/** Runs on the tablet only. The end time is a timestamp, so a slow render never drifts it. */
function Timer({ options, now }: RendererProps<"timer">) {
  const total = options.minutes * 60_000;
  const [state, setState] = useState<{ endsAt: number } | { left: number }>({ left: total });
  const left = "endsAt" in state ? Math.max(0, state.endsAt - now.getTime()) : state.left;
  const running = "endsAt" in state && left > 0;
  const seconds = Math.ceil(left / 1000);

  return (
    <div className="sb-tile sb-timer">
      <span className="sb-lbl">Timer · {options.minutes} min</span>
      <div className="tt" role="timer">
        {pad2(Math.floor(seconds / 60))}:{pad2(seconds % 60)}
      </div>
      <div className="ring">
        <span style={{ width: `${100 - (left / total) * 100}%` }} />
      </div>
      <div className="row">
        {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
        <button
          type="button"
          className="sb-btn"
          onClick={() => setState(running ? { left } : { endsAt: Date.now() + (left > 0 ? left : total) })}
        >
          {running ? "Pause" : left === total || left === 0 ? "Start" : "Resume"}
        </button>
        {left !== total && (
          // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
          <button type="button" className="sb-btn" onClick={() => setState({ left: total })}>
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

function Countdown({ options, now }: RendererProps<"countdown">) {
  const cutoff = cutoffState(options.until, now);
  const open = cutoff.state === "open";
  const hours = open ? `${pad2(Math.floor(cutoff.minutesLeft / 60))}:${pad2(cutoff.minutesLeft % 60)}` : null;
  return (
    <div className="sb-tile sb-count">
      <span className="sb-lbl">{options.label}</span>
      <div className="tt">{hours ?? "Closed"}</div>
      <span className="sb-muted">
        {open
          ? `hours : minutes · closes ${cutoff.closeAt}`
          : cutoff.state === "weekend"
            ? "Closed for the weekend"
            : "Closed for today"}
      </span>
    </div>
  );
}

function Announcements({ data }: { data: AnnouncementsData }) {
  const first = data.items[0];
  return (
    <div className="sb-tile sb-ann">
      <span className="sb-lbl">Announcement{first?.from ? ` · ${first.from}` : ""}</span>
      {first ? (
        <p>
          <b>{first.title}</b> {first.body}
        </p>
      ) : (
        <p className="sb-muted">
          {data.source === "placeholder"
            ? "Office announcements show here once Space shares them with Plaza."
            : "No announcements right now."}
        </p>
      )}
    </div>
  );
}

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

/** 1x1: this week's XP. One row: every number in a line. 2x2: XP as the hero, the rest below it. */
function Stats({ data, w, h }: { data: StatsData; w: number; h: number }) {
  const rest = [
    { label: "Finished", value: String(data.finished) },
    { label: "On time", value: data.on_time_rate === null ? "–" : percent(data.on_time_rate) },
    { label: "Focus min", value: String(data.focus_minutes) },
    { label: "Streak", value: `${data.streak}d` },
  ];
  if (w === 1) {
    return (
      <div className="sb-tile sb-stats" data-compact>
        <span className="sb-lbl">My week</span>
        <span className="sb-big">{data.xp}</span>
        <span className="sb-muted">XP · {data.finished} finished</span>
      </div>
    );
  }
  if (h >= 2) {
    return (
      <div className="sb-tile sb-stats" data-hero>
        <span className="sb-lbl">My week</span>
        <div className="hero">
          <span className="sb-huge">{data.xp}</span>
          <span className="sb-muted">XP this week</span>
        </div>
        <dl>
          {rest.map((stat) => (
            <div key={stat.label}>
              <dd>{stat.value}</dd>
              <dt>{stat.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    );
  }
  const shown = [{ label: "XP this week", value: String(data.xp) }, ...rest];
  return (
    <div className="sb-tile sb-stats">
      <span className="sb-lbl">My week</span>
      <dl>
        {shown.map((stat) => (
          <div key={stat.label}>
            <dd>{stat.value}</dd>
            <dt>{stat.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

type Goal = { label: string; value: number; target: number; text: string };

/** Progress toward your own weekly targets (set in the tile's settings). Plaza invents no company KPIs. */
function Kpi({
  data,
  options,
  w,
  h,
}: {
  data: StatsData;
  options: RendererProps<"kpi">["options"];
  w: number;
  h: number;
}) {
  const goals: Goal[] = [
    { label: "Items", value: data.finished, target: options.items, text: `${data.finished}/${options.items}` },
    {
      label: "On time",
      value: data.on_time_rate === null ? 0 : data.on_time_rate * 100,
      target: options.on_time,
      text: data.on_time_rate === null ? "–" : percent(data.on_time_rate),
    },
    {
      label: "Focus",
      value: data.focus_minutes,
      target: options.focus_minutes,
      text: `${data.focus_minutes}/${options.focus_minutes}m`,
    },
  ].filter((goal) => goal.target > 0);
  const single = w === 1 && h === 1;
  const rings = (w >= 2 && h >= 2) || single;
  return (
    <div className="sb-tile sb-kpi" data-rings={rings} data-short={h === 1 && !single} data-single={single}>
      <span className="sb-lbl">Weekly goals</span>
      <ul>
        {(single ? goals.slice(0, 1) : goals).map((goal) => {
          const done = Math.min(1, goal.value / goal.target);
          return (
            <li key={goal.label} style={{ "--p": done } as CSSProperties} data-met={done >= 1}>
              <span className="bar" aria-hidden>
                <span />
              </span>
              <b>{goal.text}</b>
              <span className="sb-muted">{goal.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const COLUMN_NAME: Record<KanbanGroup, string> = {
  backlog: "Backlog",
  unstarted: "To do",
  started: "In progress",
  completed: "Done this week",
};

/**
 * Read only: a card opens the item in Space. Small tiles count the columns instead; at 2x2 and up
 * the columns show, scrolling sideways when they don't fit.
 */
function Kanban({ data, w, h }: { data: KanbanData; w: number; h: number }) {
  const total = (group: KanbanGroup) => data.columns.find((column) => column.group === group)?.total ?? 0;
  if (w === 1) {
    return (
      <div className="sb-tile sb-kanban" data-compact>
        <span className="sb-lbl">In progress</span>
        <span className="sb-big">{total("started")}</span>
        <span className="sb-muted">
          {total("unstarted")} to do · {total("completed")} done
        </span>
      </div>
    );
  }
  if (h === 1) {
    return (
      <div className="sb-tile sb-stats sb-kanban" data-compact>
        <span className="sb-lbl">Kanban</span>
        <dl>
          {data.columns.map((column) => (
            <div key={column.group}>
              <dd>{column.total}</dd>
              <dt>{COLUMN_NAME[column.group]}</dt>
            </div>
          ))}
        </dl>
      </div>
    );
  }
  return <KanbanColumns data={data} />;
}

function KanbanColumns({ data }: { data: KanbanData }) {
  const { workspaceSlug, mode } = usePlazaLocation();
  const href = (ref: string) => (mode === "app" && workspaceSlug ? `/${workspaceSlug}/browse/${ref}/` : null);
  return (
    <div className="sb-tile sb-kanban">
      <div className="cols">
        {data.columns.map((column) => (
          <section key={column.group} aria-label={COLUMN_NAME[column.group]}>
            <span className="sb-lbl">
              {COLUMN_NAME[column.group]} · {column.total}
            </span>
            <ul>
              {column.items.map((item) => {
                const link = href(item.ref);
                const body = (
                  <>
                    {item.priority && <i style={{ background: PRIORITY_COLOR[item.priority] }} />}
                    <span>{item.name}</span>
                    <em>{item.ref}</em>
                  </>
                );
                return (
                  <li key={item.ref}>
                    {link ? (
                      <a href={link} target="_top">
                        {body}
                      </a>
                    ) : (
                      <div>{body}</div>
                    )}
                  </li>
                );
              })}
              {column.total > column.items.length && (
                <li className="sb-more">+{column.total - column.items.length} more in Space</li>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** One renderer per feed or screen widget. A new one fails to compile until it has a renderer. */
export const RENDERERS: { [K in LiveWidgetKey]: (props: RendererProps<K>) => ReactNode } = {
  clock: Clock,
  logo: ({ data }) => <Logo data={data} />,
  tasks: ({ data, w, h }) => <Tasks data={data} w={w} h={h} />,
  calendar: ({ data, now, w, h }) => <Calendar data={data} now={now} w={w} h={h} />,
  weather: ({ data, w, h }) => <Weather data={data} w={w} h={h} />,
  timer: Timer,
  countdown: Countdown,
  announcements: ({ data }) => <Announcements data={data} />,
  radio: ({ data, w, h, surface }) => <RadioWidget data={data} w={w} h={h} playable={surface === "home"} />,
  stats: ({ data, w, h }) => <Stats data={data} w={w} h={h} />,
  kpi: ({ data, options, w, h }) => <Kpi data={data} options={options} w={w} h={h} />,
  kanban: ({ data, w, h }) => <Kanban data={data} w={w} h={h} />,
};

export function TileMessage({ widget, children }: { widget: WidgetKey; children: ReactNode }) {
  return (
    <div className="sb-tile">
      <span className="sb-lbl">{WIDGETS[widget].name}</span>
      <p className="sb-muted">{children}</p>
    </div>
  );
}
