import {
  DEFAULT_PHOTO_CONFIG,
  PHOTO_BACKDROPS,
  PHOTO_EXPRESSIONS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  PHOTO_LAYOUTS,
  PHOTO_POSES,
  PHOTO_STICKERS,
  type PhotoPerson,
} from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import {
  BoothDock,
  boothControls,
  FILTER_NAMES,
  LAYOUT_NAMES,
  STICKER_NAMES,
  type BoothControlsProps,
} from "./booth-controls";
import { BACKDROP_NAMES, FRAME_NAMES } from "./looks";
import { EXPRESSIONS, POSES } from "./poses";

const people: PhotoPerson[] = [
  { sub: "ana", name: "Ana", pose: "wave", expression: "grin" },
  { sub: "budi", name: "Budi", pose: "stand", expression: "smile" },
];
const props = (over: Partial<BoothControlsProps> = {}): BoothControlsProps => ({
  host: true,
  hostSub: "ana",
  people,
  me: people[0],
  config: { ...DEFAULT_PHOTO_CONFIG, stickers: ["speech"] },
  onPose: () => {},
  onExpression: () => {},
  onConfig: () => {},
  onExit: () => {},
  ...over,
});
const render = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);

describe("BoothDock", () => {
  test("is a tablist that scrolls sideways, with a tabpanel for the active tab only", () => {
    const out = render(<BoothDock {...props()} />);
    const list = out.match(/<div[^>]*role="tablist"[^>]*>/)![0];
    expect(list).toContain("overflow-x-auto");
    expect(list).toContain("flex-nowrap");
    expect(list).toContain("[scrollbar-width:none]");
    // Radix marks the inactive panels hidden; exactly one is shown, the first tab's.
    const shown = out.match(/<div[^>]*role="tabpanel"[^>]*>/g)!.filter((p) => !p.includes(" hidden"));
    expect(shown).toHaveLength(1);
    expect(shown[0]).toContain('data-testid="booth-panel-pose"');
  });

  test("the host gets every tab in dock order, plus the way out; each tab has an accessible name", () => {
    const out = render(<BoothDock {...props()} />);
    const order = [...out.matchAll(/role="tab"[^>]*data-testid="booth-tool-(\w+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["pose", "face", "layout", "backdrop", "frame", "filter", "props", "people"]);
    expect(out).toContain('data-testid="booth-tool-exit"');
    expect(out).toContain('aria-label="Your pose: Wave"');
    expect(out).toContain('aria-label="Close studio"');
    expect(out).not.toContain("booth-tool-sound");
    expect(out).not.toContain("booth-tool-photos");
  });

  test("a guest gets pose, face, people and Leave, not the look of the picture", () => {
    const out = render(<BoothDock {...props({ host: false, me: people[1] })} />);
    for (const id of ["people", "pose", "face", "exit"]) expect(out).toContain(`booth-tool-${id}"`);
    for (const id of ["layout", "backdrop", "frame", "filter", "props"]) expect(out).not.toContain(`booth-tool-${id}"`);
    expect(out).toContain('aria-label="Leave the studio"');
  });

  test("every option of the old list is in a tab", () => {
    const panels = Object.fromEntries(boothControls(props()).map((c) => [c.id, render(c.panel)]));
    for (const id of PHOTO_POSES) expect(panels.pose).toContain(POSES[id].name);
    for (const id of PHOTO_EXPRESSIONS) expect(panels.face).toContain(EXPRESSIONS[id].name);
    for (const id of PHOTO_LAYOUTS) expect(panels.layout).toContain(LAYOUT_NAMES[id]);
    for (const id of PHOTO_BACKDROPS) expect(panels.backdrop).toContain(BACKDROP_NAMES[id]);
    for (const id of PHOTO_FRAMES) expect(panels.frame).toContain(FRAME_NAMES[id]);
    for (const id of PHOTO_FILTERS) expect(panels.filter).toContain(FILTER_NAMES[id]);
    for (const id of PHOTO_STICKERS) expect(panels.props).toContain(STICKER_NAMES[id].split(" ").slice(1).join(" "));
    expect(panels.props).toContain("Speech bubble text");
    expect(panels.people).toContain("Ana");
    expect(panels.people).toContain("Budi");
    expect(panels.people).toContain("Host");
    // The current choice is marked.
    expect(panels.pose).toMatch(/aria-pressed="true"[^>]*>[^<]*Wave/);
  });
});
