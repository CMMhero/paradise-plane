import {
  FLANGE_CLASSES,
  PACK_SPECS,
  isAway,
  LOBBY_CHANNEL,
  LobbyDirectoryEvent,
  type GameId,
  type PlayStatus,
  type Surface,
  type WidgetKey,
} from "@plaza/contracts";
import { GameIcon, type IconGame } from "../components/games/game-icon";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Medal } from "../components/achievements/medal";
import { Heatmap } from "../components/streak/heatmap";
import { useCountdown, useStartFocus, useTimerAction } from "../features/focus/use-focus";
import { useFeatures } from "../hooks/use-features";
import { useGames } from "../hooks/use-games";
import { useSapDaily } from "../hooks/use-sap-lab";
import { useDailyPack } from "../lib/cards-api";
import { bonusLine, streakLine, useClaimDailyPack, useResetCountdown } from "../pages/collection/daily-pack";
import { useChannel } from "../lib/realtime-context";
import { ACHIEVEMENTS_KEY, fetchAchievements, fetchStreak, STREAK_KEY } from "../lib/streaks-api";
import { fetchXpMe } from "../lib/xp";
import { fetchPeople } from "../pages/leaderboard/api";
import { usePlazaLocation } from "../plaza-context";
import { Hint } from "../components/ui/tooltip";
import { pad2 } from "./lib";
import { OpenProfile, PersonLink } from "../features/profiles/profile-popup";
import { AWARDS_HREF } from "../pages/areas/arena-tabs";

/** Widgets that read the person's own Plaza APIs. */
export type SessionWidgetKey = Extract<
  WidgetKey,
  "focus" | "streak" | "xp" | "leaderboard" | "badges" | "games" | "daily_pack" | "sap" | "lobby"
>;
type Props = { w: number; h: number; surface: Surface };

function Shell({ label, more, children }: { label: string; more?: { to: string; text: string }; children: ReactNode }) {
  const { href } = usePlazaLocation();
  return (
    <div className="sb-tile sb-plaza">
      <span className="sb-lbl sb-head">
        {label}
        {more && (
          <Link className="sb-link" to={href(more.to)}>
            {more.text}
          </Link>
        )}
      </span>
      {children}
    </div>
  );
}

/**
 * A name in a tile. On Home it opens that person's profile popup; on a wall display (nobody at the
 * keyboard, often a paired screen without a session) it stays plain text.
 */
function TileName({
  sub,
  name,
  surface,
  children,
}: {
  sub: string;
  name: string;
  surface: Surface;
  children?: ReactNode;
}) {
  if (surface !== "home") return <>{children ?? name}</>;
  return (
    <PersonLink sub={sub} name={name}>
      {children ?? name}
    </PersonLink>
  );
}

function Loading({ label, error }: { label: string; error: unknown }) {
  return (
    <Shell label={label}>
      <p className="sb-muted">{error ? "Couldn't load this right now." : "Loading…"}</p>
    </Shell>
  );
}

function Focus({ w }: Props) {
  const { seconds, me } = useCountdown();
  const start = useStartFocus();
  const action = useTimerAction();
  if (!me) return <Loading label="Focus" error={null} />;
  const timer = me.timer;
  const busy = start.isPending || action.isPending;
  const shown = seconds ?? timer?.remaining_s ?? me.settings.focus_min * 60;
  return (
    <Shell label={timer?.phase === "break" ? "Break" : "Focus"} more={{ to: "/focus", text: "Open" }}>
      <div className="sb-row">
        <span className="sb-big" role="timer">
          {pad2(Math.floor(shown / 60))}:{pad2(shown % 60)}
        </span>
        {w >= 2 && (
          <span className="sb-muted">
            {timer?.item ? timer.item.ref : `${me.today.blocks} blocks · ${me.today.minutes} min today`}
          </span>
        )}
      </div>
      <div className="sb-row">
        {!timer && (
          // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
          <button type="button" className="sb-btn" disabled={busy} onClick={() => start.mutate(null)}>
            Start
          </button>
        )}
        {timer && (
          // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
          <button
            type="button"
            className="sb-btn"
            disabled={busy}
            onClick={() => action.mutate(timer.status === "running" ? "pause" : "resume")}
          >
            {timer.status === "running" ? "Pause" : "Resume"}
          </button>
        )}
        {timer && (
          // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
          <button type="button" className="sb-btn" disabled={busy} onClick={() => action.mutate("finish")}>
            Stop
          </button>
        )}
      </div>
    </Shell>
  );
}

function Streak({ w, h }: Props) {
  const streak = useQuery({ queryKey: STREAK_KEY, queryFn: fetchStreak, refetchInterval: 5 * 60_000 });
  if (!streak.data) return <Loading label="Streak" error={streak.error} />;
  const { current, best, week } = streak.data;
  return (
    <Shell label="Streak" more={{ to: "/profile", text: "Achievements" }}>
      <div className="sb-row">
        <span className="sb-big">
          <Flame className="sb-flame" aria-hidden /> {current}
        </span>
        <span className="sb-muted">best {best}</span>
      </div>
      {w >= 2 && (
        <ol className="sb-dots" aria-label="This week">
          {week.map((day) => (
            <Hint key={day.date} label={`${day.date}: ${day.status}`}>
              <li data-status={day.status} />
            </Hint>
          ))}
        </ol>
      )}
      {w >= 4 && h >= 2 && (
        <div className="sb-heatmap">
          <Heatmap />
        </div>
      )}
    </Shell>
  );
}

function Xp({ w }: Props) {
  const xp = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe });
  if (!xp.data) return <Loading label="XP" error={xp.error} />;
  const { season_xp, flange_class, next, progress, level } = xp.data;
  const top = flange_class === FLANGE_CLASSES[FLANGE_CLASSES.length - 1];
  return (
    <Shell label="XP and class" more={{ to: "/arena?tab=xp", text: "Open" }}>
      <div className="sb-row">
        <span className="sb-big">Class {flange_class}</span>
        {w >= 2 && <span className="sb-muted">{season_xp.toLocaleString("en-GB")} XP this season</span>}
      </div>
      <div className="sb-meter" aria-label={`${Math.round(progress * 100)}% to the next class`}>
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <span className="sb-muted">
        {top || !next
          ? "Top class"
          : `${(next.at - season_xp).toLocaleString("en-GB")} XP to class ${next.flange_class}`}
      </span>
      <span className="sb-muted">
        Level {level.level} · {level.total.toLocaleString("en-GB")} level XP
      </span>
    </Shell>
  );
}

/** 1x1: where you stand. One row: the top five side by side. Taller: the top five as a list. */
function Leaderboard({ w, h, surface }: Props) {
  const board = useQuery({ queryKey: ["leaderboard", "people", null], queryFn: () => fetchPeople(null) });
  if (!board.data) return <Loading label="Leaderboard" error={board.error} />;
  const ranked = board.data.entries.filter((p) => p.rank !== null);
  const me = board.data.me;
  if (w === 1 && h === 1) {
    return (
      <Shell label="This season">
        <span className="sb-big">{me?.rank ? `#${me.rank}` : "–"}</span>
        <span className="sb-muted sb-clip">
          {me ? `${me.xp} XP` : ""}
          {ranked[0] && !ranked[0].is_me ? ` · ${ranked[0].name.split(" ")[0]} leads` : ""}
        </span>
      </Shell>
    );
  }
  const top = ranked.slice(0, h >= 2 || w >= 2 ? 5 : 3);
  if (h === 1 && w >= 2) {
    return (
      <Shell label="Top five this season" more={{ to: "/arena?tab=leaderboard", text: "All" }}>
        {top.length === 0 ? (
          <p className="sb-muted">Nobody has XP this season yet.</p>
        ) : (
          <ol className="sb-podium">
            {top.map((person) => (
              <Hint key={person.sub} label={person.name}>
                <li data-me={person.is_me}>
                  <b>{person.rank}</b>
                  <span>
                    <TileName sub={person.sub} name={person.name} surface={surface}>
                      {person.name.split(" ")[0]}
                    </TileName>
                  </span>
                  <em>{person.xp}</em>
                </li>
              </Hint>
            ))}
          </ol>
        )}
      </Shell>
    );
  }
  return (
    <Shell label="This season" more={{ to: "/arena?tab=leaderboard", text: "All" }}>
      {top.length === 0 ? (
        <p className="sb-muted">Nobody has XP this season yet.</p>
      ) : (
        <ol className="sb-list">
          {top.map((person) => (
            <li key={person.sub} data-me={person.is_me}>
              <b>{person.rank}</b>
              <span>
                <TileName sub={person.sub} name={person.name} surface={surface} />
              </span>
              <em>{person.xp} XP</em>
            </li>
          ))}
        </ol>
      )}
      {me && !top.some((p) => p.is_me) && (
        <span className="sb-muted">
          You: {me.rank ? `#${me.rank}` : "unranked"} · {me.xp} XP
        </span>
      )}
    </Shell>
  );
}

function Badges() {
  const badges = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements });
  if (!badges.data) return <Loading label="Achievements" error={badges.error} />;
  return (
    <Shell label="Achievements" more={{ to: AWARDS_HREF, text: "All" }}>
      {badges.data.pinned.length === 0 ? (
        <p className="sb-muted">Earn an achievement and it shows here.</p>
      ) : (
        <ul className="sb-badges">
          {badges.data.pinned.map((badge) => (
            <Hint key={badge.code} label={badge.name}>
              <li>
                <Medal code={badge.code} tier={badge.tier} className="sb-medal" />
                <small>{badge.name}</small>
              </li>
            </Hint>
          ))}
        </ul>
      )}
    </Shell>
  );
}

const GAME_NAME = {
  "kata-pipa": "Kata Pipa",
  "sambung-pipa": "Sambung Pipa",
  "group-up": "Group Up",
  "spec-match": "Spec Match",
  "fitting-fit": "Fitting Fit",
  "rack-run": "Rack Run",
  "whats-that-part": "What's That Part?",
  "pipe-sort": "Pipe Sort",
} as const satisfies Record<GameId, string>;
const PLAY_TEXT = { new: "Play", playing: "Continue", won: "Solved", lost: "Done" } as const;

const isDone = (status: PlayStatus) => status === "won" || status === "lost";

type GameRow = { icon: IconGame; name: string; number: number; streak: string; to: string; done: boolean; go: string };

/** The daily games and the Daily SAP. They do not all fit a one-row tile, so it shows the two still to play first. */
function Games({ w, h }: Props) {
  const { href } = usePlazaLocation();
  const { isOn } = useFeatures();
  const [withGames, withSap] = [isOn("games"), isOn("sap-lab")];
  const games = useGames(withGames);
  const sap = useSapDaily(withSap);
  if ((withGames && !games.data) || (withSap && !sap.data && !sap.error))
    return <Loading label="Daily games" error={games.error ?? sap.error} />;
  const all: GameRow[] = (withGames ? games.data!.games : []).map(({ today, stats }) => ({
    icon: today.game,
    name: GAME_NAME[today.game],
    number: today.number,
    streak: stats.current_streak > 0 ? `${stats.current_streak} won in a row` : "",
    to: `/games/${today.game}`,
    done: isDone(today.status),
    go: PLAY_TEXT[today.status],
  }));
  if (withSap && sap.data) {
    const { number, status, stats } = sap.data;
    all.push({
      icon: "daily-sap",
      name: "Daily SAP",
      number,
      streak: stats.current_streak > 0 ? `${stats.current_streak} days in a row` : "",
      to: "/sap-lab/daily",
      done: status === "done",
      go: status === "done" ? "Done" : PLAY_TEXT[status],
    });
  }
  const done = all.filter((row) => row.done).length;
  const shown = h > 1 ? all : [...all].sort((a, b) => Number(a.done) - Number(b.done)).slice(0, 2);
  return (
    <Shell label={`Daily games · ${done}/${all.length}`} more={{ to: "/games", text: "All" }}>
      <ul className="sb-list">
        {shown.map((row) => (
          <li key={row.icon}>
            <span>
              <GameIcon game={row.icon} className="sb-game" />
              {w === 1 ? row.name : `${row.name} #${row.number}`}
            </span>
            {w > 1 && <em>{row.streak}</em>}
            <Link className="sb-btn" to={href(row.to)} data-done={row.done}>
              {row.go}
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** The free daily pack: claim it, or count down to the next one. Compact; the Collection page has the full card. */
function DailyPack({ w }: Props) {
  const { href } = usePlazaLocation();
  const daily = useDailyPack();
  const claim = useClaimDailyPack();
  const left = useResetCountdown(daily.data, () => void daily.refetch());
  const status = daily.data;
  if (!status) return <Loading label="Daily pack" error={daily.error} />;
  if (!status.enabled)
    return (
      <Shell label="Daily pack">
        <p className="sb-muted">Daily packs are switched off.</p>
      </Shell>
    );
  const spec = PACK_SPECS[status.tier_today];
  const bonus = bonusLine(status);
  return (
    <Shell label="Daily pack" more={{ to: "/collection", text: "Collection" }}>
      <div className="sb-row" data-state={status.claimed ? "claimed" : "claimable"}>
        {status.claimed ? (
          <>
            <span className="sb-big" role="timer" aria-label="Time until the next pack">
              {left}
            </span>
            <span className="sb-muted">Claimed. Next pack</span>
            {!status.claimed.opened && (
              <Link className="sb-btn" to={href("/collection/open")}>
                Open it
              </Link>
            )}
          </>
        ) : (
          <>
            <span className="sb-big">{spec.tier}</span>
            {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
            <button type="button" className="sb-btn" disabled={claim.pending} onClick={claim.claim}>
              {claim.pending ? "Claiming…" : "Claim"}
            </button>
          </>
        )}
      </div>
      {claim.message && <span className="sb-muted">{claim.message}</span>}
      {w >= 2 && (
        <span className="sb-muted">
          {spec.hint} · {streakLine(status)}
          {bonus ? ` · ${bonus}` : ""}
        </span>
      )}
    </Shell>
  );
}

function Sap() {
  const { href } = usePlazaLocation();
  const daily = useSapDaily();
  if (!daily.data) return <Loading label="Daily SAP" error={daily.error} />;
  const { number, status, score, items } = daily.data;
  return (
    <Shell label={`Daily SAP #${number}`}>
      <div className="sb-row">
        <span className="sb-big">{status === "done" ? `${score ?? 0}/${items.length}` : "3 min"}</span>
        <Link className="sb-btn" to={href("/sap-lab/daily")}>
          {status === "new" ? "Start" : status === "playing" ? "Continue" : "Review"}
        </Link>
      </div>
      <span className="sb-muted">{status === "done" ? "Done for today." : "A few minutes of SAP a day."}</span>
    </Shell>
  );
}

function Lobby({ w, surface }: Props) {
  const [directory, setDirectory] = useState<LobbyDirectoryEvent | null>(null);
  useChannel(LOBBY_CHANNEL, (message) => {
    if (message.type !== "event") return;
    const parsed = LobbyDirectoryEvent.safeParse(message.data);
    if (parsed.success) setDirectory(parsed.data);
  });
  const online = directory?.online ?? [];
  return (
    <Shell label="Lobby" more={{ to: "/lobby", text: "Go in" }}>
      <div className="sb-row">
        <span className="sb-big">{directory ? online.length : "…"}</span>
        <span className="sb-muted">online</span>
      </div>
      {w >= 2 && online.length > 0 && (
        <ul className="sb-faces" aria-label="Online now">
          {online.slice(0, 8).map((person) => (
            <Hint key={person.sub} label={person.name}>
              <li data-idle={isAway(person)}>
                {surface === "home" ? (
                  <OpenProfile
                    sub={person.sub}
                    name={person.name}
                    variant="face"
                    className="size-full items-center justify-center"
                  >
                    {person.initials}
                  </OpenProfile>
                ) : (
                  person.initials
                )}
              </li>
            </Hint>
          ))}
        </ul>
      )}
    </Shell>
  );
}

export const SESSION_RENDERERS: { [K in SessionWidgetKey]: (props: Props) => ReactNode } = {
  focus: Focus,
  streak: Streak,
  xp: Xp,
  leaderboard: Leaderboard,
  badges: Badges,
  games: Games,
  daily_pack: DailyPack,
  sap: Sap,
  lobby: Lobby,
};
