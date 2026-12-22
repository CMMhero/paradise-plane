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
  BoothControls,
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
  muted: false,
  onPose: () => {},
  onExpression: () => {},
  onConfig: () => {},
  onMuted: () => {},
  onGallery: () => {},
  onExit: () => {},
  ...over,
});
const render = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);

describe("BoothControls toolbar", () => {
  test("is one horizontal row that scrolls sideways and never wraps", () => {
    const out = render(<BoothControls {...props()} />);
    const open = out.match(/<div role="toolbar"[^>]*>/)![0];
    expect(open).toContain('aria-orientation="horizontal"');
    expect(open).toContain("overflow-x-auto");
    expect(open).toContain("flex-nowrap");
    expect(open).toContain("snap-x");
    expect(open).toContain("[scrollbar-width:none]");
    expect(open).toContain("mask-image");
    expect(open).not.toContain("flex-wrap ");
    expect(out.match(/role="toolbar"/g)).toHaveLength(1);
  });

  test("the host gets every control; each pill has an accessible name and a 44px hit area", () => {
    const out = render(<BoothControls {...props()} />);
    for (const id of [
      "people",
      "pose",
      "face",
      "layout",
      "backdrop",
      "frame",
      "filter",
      "props",
      "sound",
      "photos",
      "exit",
    ])
      expect(out).toContain(`data-testid="booth-tool-${id}"`);
    const pills = out.match(/<button[^>]*data-testid="booth-tool-[^"]*"[^>]*>/g)!;
    for (const pill of pills) {
      expect(pill).toMatch(/aria-label="[^"]+"/);
      expect(pill).toContain("after:-inset-y-1.5");
      expect(pill).toContain("h-8");
    }
    expect(out).toContain('aria-label="Your pose: Wave"');
    expect(out).toContain('aria-label="Close studio"');
  });

  test("a guest gets pose, face, people, sound, photos and Leave, not the look of the picture", () => {
    const out = render(<BoothControls {...props({ host: false, me: people[1] })} />);
    for (const id of ["people", "pose", "face", "sound", "photos", "exit"]) expect(out).toContain(`booth-tool-${id}"`);
    for (const id of ["layout", "backdrop", "frame", "filter", "props"]) expect(out).not.toContain(`booth-tool-${id}"`);
    expect(out).toContain('aria-label="Leave the studio"');
  });

  test("sound toggles on tap and says its state", () => {
    let muted: boolean | null = null;
    const sound = boothControls(props({ onMuted: (m) => (muted = m) })).find((c) => c.id === "sound")!;
    expect(sound.panel).toBeUndefined();
    sound.onClick!();
    expect(muted).toBe(true);
    expect(render(<BoothControls {...props({ muted: true })} />)).toMatch(
      /aria-pressed="false"[^>]*booth-tool-sound|booth-tool-sound[^>]*aria-pressed="false"/,
    );
  });

  test("every option of the old list is in a panel", () => {
    const panels = Object.fromEntries(boothControls(props()).map((c) => [c.id, c.panel ? render(c.panel) : ""]));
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
