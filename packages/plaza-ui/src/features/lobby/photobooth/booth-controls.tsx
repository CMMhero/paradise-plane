import {
  PHOTO_BACKDROPS,
  PHOTO_BUBBLE_MAX,
  PHOTO_EXPRESSIONS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  PHOTO_LAYOUTS,
  PHOTO_MAX_PEOPLE,
  PHOTO_POSES,
  PHOTO_STICKERS,
  type PhotoConfig,
  type PhotoExpression,
  type PhotoPerson,
  type PhotoPose,
} from "@plaza/contracts";
import { Blend, Crown, Frame, Image, LayoutGrid, LogOut, PersonStanding, Smile, Sparkles, Users } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PersonLink } from "../../profiles/profile-popup";
import { BACKDROP_NAMES, FRAME_NAMES } from "./looks";
import { EXPRESSIONS, POSES } from "./poses";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { OptionChip, OptionGroup, ToolbarPill } from "./booth-toolbar";

export const LAYOUT_NAMES = {
  single: "Single",
  grid4: "2x2 grid",
  vertical4: "4 in a column",
  wide: "Wide group",
} as const;
export const FILTER_NAMES = {
  none: "None",
  sepia: "Sepia",
  mono: "Mono",
  cool: "Cool",
  warm: "Warm",
  vivid: "Vivid",
  vintage: "Vintage",
} as const;
export const STICKER_NAMES = {
  partyhat: "🎉 Party hat",
  sunglasses: "🕶️ Sunglasses",
  crown: "👑 Crown",
  speech: "💬 Speech bubble",
  confetti: "🎊 Confetti",
  hearts: "💕 Hearts",
} as const;

export type BoothControlsProps = {
  host: boolean;
  hostSub: string | null;
  people: readonly PhotoPerson[];
  /** You, in the session (your pose and face), or undefined. */
  me: PhotoPerson | undefined;
  config: PhotoConfig | undefined;
  onPose: (pose: PhotoPose) => void;
  onExpression: (expression: PhotoExpression) => void;
  onConfig: (patch: Partial<PhotoConfig>) => void;
  /** Close the studio (host) or leave it (guest). */
  onExit: () => void;
};

/** One tab of the dock: what it is called and what its options are. */
export type BoothControl = {
  id: string;
  name: string;
  text: string;
  icon: ReactNode;
  /** The tab's options. */
  panel: ReactNode;
  on?: boolean;
};

/**
 * Every setting of the studio as a dock tab: who is in, your pose and face, then (host only) the
 * look of the picture. Sound and My photos live in the panel header, the way out in the dock.
 */
export function boothControls(p: BoothControlsProps): BoothControl[] {
  const controls: BoothControl[] = [
    {
      id: "people",
      name: `People in the studio: ${p.people.length} of ${PHOTO_MAX_PEOPLE}`,
      text: `${p.people.length}/${PHOTO_MAX_PEOPLE}`,
      icon: <Users />,
      panel: (
        <ol className="flex flex-col gap-0.5 px-1 pb-1 text-13" aria-label="People in the studio">
          {p.people.map((person, i) => (
            <li key={person.sub} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1">
              <span className="w-4 shrink-0 text-right text-12 text-secondary tabular-nums">{i + 1}</span>
              <span className="min-w-0 truncate">
                <PersonLink sub={person.sub} name={person.name} />
              </span>
              {person.sub === p.hostSub ? (
                <span className="ml-auto flex shrink-0 items-center gap-1 text-12 text-secondary">
                  <Crown aria-hidden className="size-3.5" />
                  Host
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      ),
    },
    {
      id: "pose",
      name: `Your pose: ${p.me ? POSES[p.me.pose].name : "none"}`,
      text: p.me ? POSES[p.me.pose].name : "Pose",
      icon: <PersonStanding />,
      panel: (
        <OptionGroup label="Your pose">
          {PHOTO_POSES.map((id) => (
            <OptionChip key={id} on={p.me?.pose === id} onClick={() => p.onPose(id)}>
              {POSES[id].emoji} {POSES[id].name}
            </OptionChip>
          ))}
        </OptionGroup>
      ),
    },
    {
      id: "face",
      name: `Your face: ${p.me ? EXPRESSIONS[p.me.expression].name : "none"}`,
      text: p.me ? EXPRESSIONS[p.me.expression].name : "Face",
      icon: <Smile />,
      panel: (
        <OptionGroup label="Your face">
          {PHOTO_EXPRESSIONS.map((id) => (
            <OptionChip key={id} on={p.me?.expression === id} onClick={() => p.onExpression(id)}>
              {EXPRESSIONS[id].emoji} {EXPRESSIONS[id].name}
            </OptionChip>
          ))}
        </OptionGroup>
      ),
    },
  ];

  const config = p.config;
  if (p.host && config) {
    const stickers = config.stickers;
    controls.push(
      {
        id: "layout",
        name: `Layout: ${LAYOUT_NAMES[config.layout]}`,
        text: LAYOUT_NAMES[config.layout],
        icon: <LayoutGrid />,
        panel: (
          <OptionGroup label="Layout">
            {PHOTO_LAYOUTS.map((id) => (
              <OptionChip key={id} on={config.layout === id} onClick={() => p.onConfig({ layout: id })}>
                {LAYOUT_NAMES[id]}
              </OptionChip>
            ))}
          </OptionGroup>
        ),
      },
      {
        id: "backdrop",
        name: `Backdrop: ${BACKDROP_NAMES[config.backdrop]}`,
        text: BACKDROP_NAMES[config.backdrop],
        icon: <Image />,
        panel: (
          <OptionGroup label="Backdrop">
            {PHOTO_BACKDROPS.map((id) => (
              <OptionChip key={id} on={config.backdrop === id} onClick={() => p.onConfig({ backdrop: id })}>
                {BACKDROP_NAMES[id]}
              </OptionChip>
            ))}
          </OptionGroup>
        ),
      },
      {
        id: "frame",
        name: `Frame: ${FRAME_NAMES[config.frame]}`,
        text: FRAME_NAMES[config.frame],
        icon: <Frame />,
        panel: (
          <OptionGroup label="Frame">
            {PHOTO_FRAMES.map((id) => (
              <OptionChip key={id} on={config.frame === id} onClick={() => p.onConfig({ frame: id })}>
                {FRAME_NAMES[id]}
              </OptionChip>
            ))}
          </OptionGroup>
        ),
      },
      {
        id: "filter",
        name: `Filter: ${FILTER_NAMES[config.filter]}`,
        text: config.filter === "none" ? "Filter" : FILTER_NAMES[config.filter],
        icon: <Blend />,
        on: config.filter !== "none",
        panel: (
          <OptionGroup label="Filter">
            {PHOTO_FILTERS.map((id) => (
              <OptionChip key={id} on={config.filter === id} onClick={() => p.onConfig({ filter: id })}>
                {FILTER_NAMES[id]}
              </OptionChip>
            ))}
          </OptionGroup>
        ),
      },
      {
        id: "props",
        name: `Stickers and props: ${stickers.length} on`,
        text: stickers.length > 0 ? `Props ${stickers.length}` : "Props",
        icon: <Sparkles />,
        on: stickers.length > 0,
        panel: (
          <div className="flex flex-col gap-2">
            <OptionGroup label="Stickers and props">
              {PHOTO_STICKERS.map((id) => (
                <OptionChip
                  key={id}
                  on={stickers.includes(id)}
                  onClick={() =>
                    p.onConfig({
                      stickers: stickers.includes(id) ? stickers.filter((s) => s !== id) : [...stickers, id],
                    })
                  }
                >
                  {STICKER_NAMES[id]}
                </OptionChip>
              ))}
            </OptionGroup>
            {stickers.includes("speech") ? (
              <BubbleInput value={config.bubble} onCommit={(bubble) => p.onConfig({ bubble })} />
            ) : null}
          </div>
        ),
      },
    );
  }

  return controls;
}

/** The dock's tab order: what people reach for first, the people list last. */
const DOCK_ORDER = ["pose", "face", "layout", "backdrop", "frame", "filter", "props", "people"];

/**
 * The studio's settings as a tabbed dock: a tab row that scrolls sideways (with the way out at its
 * end) over the active tab's options, shown inline. Radix Tabs gives the tablist/tab/tabpanel
 * roles, roving focus and arrow keys. Guests only get the tabs they could use before.
 */
export function BoothDock(props: BoothControlsProps) {
  const tabs = boothControls(props).sort((a, b) => DOCK_ORDER.indexOf(a.id) - DOCK_ORDER.indexOf(b.id));
  const [picked, setPicked] = useState(DOCK_ORDER[0]);
  const active = tabs.some((t) => t.id === picked) ? picked : (tabs[0]?.id ?? "");
  return (
    <Tabs
      value={active}
      onValueChange={setPicked}
      data-testid="booth-dock"
      className="h-full min-h-0 gap-0 border-t border-subtle bg-surface-1"
    >
      {/* Every tab and the way out stay on screen: a grid that wraps to a second row, never a hidden scroller. */}
      <div className={`grid shrink-0 gap-1 px-2 py-1 ${tabs.length > 4 ? "grid-cols-5" : "grid-cols-4"}`}>
        <TabsList aria-label="Photo settings" data-testid="booth-tabs" className="contents">
          {tabs.map((c) => (
            <TabsTrigger
              key={c.id}
              value={c.id}
              aria-label={c.name}
              data-testid={`booth-tool-${c.id}`}
              className={`${TAB} data-[state=active]:shadow-none data-[state=active]:bg-accent-subtle data-[state=active]:text-accent-primary ${c.on ? "text-accent-primary" : ""}`}
            >
              <span aria-hidden className="flex size-4 items-center justify-center [&>svg]:size-4">
                {c.icon}
              </span>
              <span className="max-w-full truncate">{TAB_NAMES[c.id] ?? c.text}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <ToolbarPill
          icon={<LogOut />}
          text={props.host ? "Close" : "Leave"}
          name={props.host ? "Close studio" : "Leave the studio"}
          data-testid="booth-tool-exit"
          className={TAB}
          onClick={props.onExit}
        />
      </div>
      {tabs.map((c) => (
        <TabsContent
          key={c.id}
          value={c.id}
          aria-label={panelTitle(c.id)}
          data-testid={`booth-panel-${c.id}`}
          className="min-h-0 flex-1 gap-0 overflow-y-auto px-3 pt-1 pb-3"
        >
          {c.panel}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** A tab is its icon over a short word, so all of them fit a phone-width panel. */
const TAB = "h-11 w-full min-w-0 flex-col justify-center gap-0.5 rounded-md px-1 text-12 sm:h-11";

/** Tab words. People and Props keep their counts (`BoothControl.text`). */
const TAB_NAMES: Record<string, string> = {
  pose: "Pose",
  face: "Face",
  layout: "Layout",
  backdrop: "Backdrop",
  frame: "Frame",
  filter: "Filter",
};

const PANEL_TITLES: Record<string, string> = {
  people: "People in the studio",
  pose: "Your pose",
  face: "Your face",
  layout: "Layout",
  backdrop: "Backdrop",
  frame: "Frame",
  filter: "Filter",
  props: "Stickers and props",
};
export const panelTitle = (id: string): string => PANEL_TITLES[id] ?? id;

function BubbleInput({ value, onCommit }: { value: string; onCommit: (text: string) => void }) {
  const [text, setText] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <label className="flex flex-col gap-1 px-1 pb-1 text-12 text-secondary">
      Speech bubble text
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <input
        className="min-h-9 rounded-md bg-layer-transparent-hover px-2 py-1 text-14 text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-primary pointer-coarse:min-h-11"
        value={text}
        maxLength={PHOTO_BUBBLE_MAX}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onCommit(text.trim())}
        onKeyDown={(e) => e.key === "Enter" && onCommit(text.trim())}
      />
    </label>
  );
}
