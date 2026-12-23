import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { BoothStage, type BoothStageProps } from "./booth-stage";
import { captureSequence } from "./sequence";

const single = captureSequence({ layout: "single", phase: "posing", captured: [], retake: null });
const base: BoothStageProps = {
  preview: <canvas aria-label="Live preview of the photo" />,
  header: <div data-testid="booth-header" />,
  dock: <div data-testid="booth-dock" />,
  phase: "posing",
  host: true,
  people: 1,
  sequence: single,
  onStart: () => {},
  onCancel: () => {},
};
const html = (patch: Partial<BoothStageProps> = {}) => renderToStaticMarkup(<BoothStage {...base} {...patch} />);

describe("BoothStage", () => {
  test("stacks header, preview and the shutter row, with the dock fixed at the bottom", () => {
    const out = html();
    expect(out.indexOf("booth-header")).toBeLessThan(out.indexOf("booth-preview"));
    expect(out.indexOf("booth-preview")).toBeLessThan(out.indexOf("booth-row"));
    expect(out.indexOf("booth-row")).toBeLessThan(out.indexOf("booth-dock"));
    expect(out).toMatch(/class="[^"]*\bh-\[min\(14rem,45%\)\][^"]*"[^>]*><div data-testid="booth-dock"/);
    expect(out).not.toContain("sticky");
    expect(out).not.toContain("booth-gallery");
    expect(out).toContain("[@media(max-height:500px)]:flex-row");
    expect(out).toContain('aria-label="Take photo"');
  });

  test("the row is one 44px line and the shutter is 44px tall", () => {
    expect(html()).toMatch(/data-testid="booth-row" class="[^"]*\bh-11\b/);
    expect(html()).toMatch(/class="[^"]*\bh-11\b[^"]*"[^>]*data-testid="booth-shutter"/);
  });

  test("the studio view no longer carries the inline gallery (it stays in the header dialog)", () => {
    const panel = readFileSync(new URL("../world-photo-booth.tsx", import.meta.url), "utf8");
    expect(panel).not.toContain("booth-gallery");
    expect(panel).toContain("<DialogTitle>My photos</DialogTitle>");
  });

  test("a group shot says so", () => {
    expect(html({ people: 3 })).toContain('aria-label="Take photo for everyone"');
  });

  test("a strip shows the shot count and a progress bar; a single has none", () => {
    const grid = captureSequence({ layout: "grid4", phase: "countdown", captured: [true], retake: null });
    const out = html({ phase: "countdown", sequence: grid });
    expect(out).toContain('role="progressbar"');
    expect(out).toContain("Shot 2 of 4");
    expect(out).toContain("Hold still for shot 2 of 4");
    expect(html()).not.toContain('role="progressbar"');
  });

  test("counting: the shutter turns into Stop", () => {
    const out = html({ phase: "countdown" });
    expect(out).toContain('data-testid="booth-stop"');
    expect(out).not.toContain("booth-shutter");
  });

  test("composing shows Developing and locks the shutter", () => {
    const out = html({ phase: "composing" });
    expect(out).toContain('data-testid="booth-developing"');
    expect(out).toMatch(/data-testid="booth-shutter"[^>]*disabled/);
  });

  test("error is announced", () => {
    expect(html({ phase: "error" })).toContain('role="alert"');
  });

  test("a guest sees the wait note and no shutter", () => {
    const out = html({ host: false });
    expect(out).not.toContain("booth-shutter");
    expect(out).toContain("Host shoots");
    expect(out).toContain("the host starts the countdown.");
  });
});
