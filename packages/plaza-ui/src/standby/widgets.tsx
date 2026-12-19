import {
  WIDGETS,
  type AnnouncementsData,
  type BrandData,
  type CalendarData,
  type FeedData,
  type FeedKey,
  type IssuePriority,
  type TasksData,
  type WeatherData,
  type WidgetKey,
} from "@plaza/contracts";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import { clockText, localDate, pad2 } from "./lib";
import { RadioWidget } from "./radio-widget";

type Def<K extends WidgetKey> = (typeof WIDGETS)[K];

/** Widgets whose data exists today. Coming-soon widgets render a shared placeholder instead. */
export type LiveWidgetKey = {
  [K in WidgetKey]: Def<K>["source"] extends { kind: "coming_soon" } ? never : K;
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
};

const PRIORITY_COLOR: Record<IssuePriority, string> = {
  urgent: "var(--s-red)",
  high: "var(--s-amber)",
  medium: "var(--s-blue)",
  low: "var(--s-green)",
  none: "var(--s-fg2)",
};

/** WMO weather codes, grouped the way Open-Meteo documents them. */
function weatherLook(code: number, isDay = true): { icon: string; label: string } {
  if (code === 0) return isDay ? { icon: "☀️", label: "Clear" } : { icon: "🌙", label: "Clear" };
  if (code <= 2) return { icon: isDay ? "⛅" : "☁️", label: "Partly cloudy" };
  if (code === 3) return { icon: "☁️", label: "Cloudy" };
  if (code <= 48) return { icon: "🌫️", label: "Fog" };
  if (code <= 57) return { icon: "🌦️", label: "Drizzle" };
  if (code <= 67) return { icon: "🌧️", label: "Rain" };
  if (code <= 77) return { icon: "🌨️", label: "Snow" };
  if (code <= 82) return { icon: "🌦️", label: "Showers" };
  return { icon: "⛈️", label: "Thunderstorm" };
}

function Clock({ options, now, w }: RendererProps<"clock">) {
  return (
    <div className="sb-tile sb-clock" data-w={w}>
      <div className="t">{clockText(now, options.seconds)}</div>
      {options.date && (
        <div className="d">{now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}</div>
      )}
    </div>
  );
}

function Logo({ data }: { data: BrandData }) {
  return (
    <div className="sb-tile sb-logo">
      {data.logo_url ? (
        <img src={data.logo_url} alt={data.name} />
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

/** Shows the items that fit the tile, measured after layout, and counts the rest. */
function Tasks({ data }: { data: TasksData }) {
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

function Calendar({ data, now }: { data: CalendarData; now: Date }) {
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

function Weather({ data }: { data: WeatherData }) {
  const now = weatherLook(data.code, data.is_day);
  const rain = data.hours.find((hour) => (hour.precipitation_probability ?? 0) >= 60);
  return (
    <div className="sb-tile sb-weather">
      <span className="sb-lbl">{data.label}</span>
      <div className="big">
        <span className="ic" aria-hidden>
          {now.icon}
        </span>
        <b>{Math.round(data.temperature)}°</b>
      </div>
      <span className="sb-muted">
        {now.label}
        {rain ? ` · rain likely from ${rain.time.slice(11, 16)}` : ""}
      </span>
      <div className="hrs">
        {data.hours
          .filter((_, i) => i > 0 && i % 2 === 1)
          .slice(0, 4)
          .map((hour) => (
            <span key={hour.time}>
              {hour.time.slice(11, 13)}
              <br />
              {weatherLook(hour.code).icon} {Math.round(hour.temperature)}°
            </span>
          ))}
      </div>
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
        <button
          type="button"
          className="sb-btn"
          onClick={() => setState(running ? { left } : { endsAt: Date.now() + (left > 0 ? left : total) })}
        >
          {running ? "Pause" : left === total || left === 0 ? "Start" : "Resume"}
        </button>
        {left !== total && (
          <button type="button" className="sb-btn" onClick={() => setState({ left: total })}>
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

function Countdown({ options, now }: RendererProps<"countdown">) {
  const [h, m] = options.until.split(":").map(Number);
  const end = new Date(now);
  end.setHours(h!, m!, 0, 0);
  const left = Math.max(0, Math.round((end.getTime() - now.getTime()) / 60_000));
  return (
    <div className="sb-tile sb-count">
      <span className="sb-lbl">{options.label}</span>
      <div className="tt">{left > 0 ? `${pad2(Math.floor(left / 60))}:${pad2(left % 60)}` : "Done"}</div>
      <span className="sb-muted">{left > 0 ? "hours : minutes" : `Passed ${options.until} today`}</span>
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

/** One renderer per live widget. A widget that leaves `coming_soon` fails to compile until it has one. */
export const RENDERERS: { [K in LiveWidgetKey]: (props: RendererProps<K>) => ReactNode } = {
  clock: Clock,
  logo: ({ data }) => <Logo data={data} />,
  tasks: ({ data }) => <Tasks data={data} />,
  calendar: ({ data, now }) => <Calendar data={data} now={now} />,
  weather: ({ data }) => <Weather data={data} />,
  timer: Timer,
  countdown: Countdown,
  announcements: ({ data }) => <Announcements data={data} />,
  radio: ({ data, w, h }) => <RadioWidget data={data} w={w} h={h} />,
};

export function ComingSoon({ widget }: { widget: WidgetKey }) {
  const def = WIDGETS[widget];
  return (
    <div className="sb-tile sb-soon">
      <span className="sb-lbl">{def.name}</span>
      <span className="name">Coming soon</span>
      <span className="sb-muted">
        {def.description} Arrives with Plaza {def.source.kind === "coming_soon" ? def.source.module : ""}.
      </span>
    </div>
  );
}

export function TileMessage({ widget, children }: { widget: WidgetKey; children: ReactNode }) {
  return (
    <div className="sb-tile">
      <span className="sb-lbl">{WIDGETS[widget].name}</span>
      <p className="sb-muted">{children}</p>
    </div>
  );
}
