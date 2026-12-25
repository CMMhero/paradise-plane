import { Keyboard } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { KeyCap } from "./lobby-menu";
import { PanelHeader } from "./panel-header";
import { SHORTCUTS, type Shortcut, type ShortcutId } from "./shortcuts";

type Line = { keys: readonly string[]; action: string };
/** The key, and another letter that does the same (M or R); `=` for `+` is the same key, so it is not said. */
const line = (entry: Shortcut): Line => ({
  keys: [
    entry.label,
    ...(entry.also ?? []).filter((key) => /^[a-z]$/.test(key)).flatMap((key) => ["or", key.toUpperCase()]),
  ],
  action: entry.action,
});

const TALK: readonly ShortcutId[] = ["chat", "command", "messages", "people", "emotes"];
const VIEW: readonly ShortcutId[] = ["zoomIn", "zoomOut", "zoomReset", "recenter", "fullscreen", "help", "close"];
const CAMERA: readonly ShortcutId[] = ["cinema", "picture", "clip", "watchPrev", "watchNext"];
const MOVE: readonly ShortcutId[] = ["interact", "cycle", "rest", "map", "hallway"];

/** Every shortcut, by what it is for. A shortcut in none of the groups goes under Open. */
export function shortcutGroups(): { title: string; lines: Line[] }[] {
  const of = (ids: readonly ShortcutId[]) => SHORTCUTS.filter((entry) => ids.includes(entry.id)).map(line);
  return [
    {
      title: "Move and use",
      lines: [
        { keys: ["W", "A", "S", "D"], action: "Walk (the arrow keys too)" },
        { keys: ["Space"], action: "Jump (on a touch screen: double tap yourself)" },
        ...of(MOVE),
      ],
    },
    { title: "Talk", lines: [...of(TALK), { keys: ["1", "to", "9"], action: "Your favourite emotes" }] },
    {
      title: "Open",
      lines: SHORTCUTS.filter((entry) => ![...TALK, ...VIEW, ...MOVE, ...CAMERA].includes(entry.id)).map(line),
    },
    { title: "View", lines: of(VIEW) },
    { title: "Camera", lines: of(CAMERA) },
  ];
}

/**
 * The cheat sheet (?), from the one table that also drives the keys. It floats over the free part
 * of the room and leaves the keys on, so you can read a key and try it.
 */
export function ShortcutCard({
  style,
  onClose,
  closeTitle,
}: {
  style: CSSProperties;
  onClose: () => void;
  closeTitle: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-label="Keyboard shortcuts"
      tabIndex={-1}
      className="@container absolute z-[22] flex flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200 outline-none"
      style={style}
    >
      <PanelHeader
        heading="Keyboard shortcuts"
        icon={<Keyboard />}
        onClose={onClose}
        closeTitle={closeTitle}
        compact={false}
      />
      <div className="min-h-0 flex-1 overflow-y-auto p-4 @lg:columns-2 @lg:gap-6">
        {shortcutGroups().map((group) => (
          <section key={group.title} className="mb-4 break-inside-avoid">
            <h3 className="pb-1.5 text-12 font-medium text-secondary">{group.title}</h3>
            <dl className="flex flex-col gap-1.5">
              {group.lines.map(({ keys, action }) => (
                <div key={action} className="flex items-start gap-2 text-13">
                  <dt className="flex w-24 shrink-0 flex-wrap items-center gap-1 text-12 text-secondary">
                    {keys.map((key) =>
                      key === "to" || key === "or" ? (
                        <span key={key}>{key}</span>
                      ) : (
                        <span key={key}>
                          <KeyCap className="h-5 min-w-5">{key}</KeyCap>
                          <span className="sr-only">{key}</span>
                        </span>
                      ),
                    )}
                  </dt>
                  <dd className="min-w-0 flex-1">{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-12 text-secondary">Shortcuts pause while you type.</p>
      </div>
    </div>
  );
}
