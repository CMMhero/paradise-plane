import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { BoothStage, type BoothStageProps } from "./booth-stage";

const base: BoothStageProps = {
  preview: <canvas aria-label="Live preview of the photo" />,
  phase: "idle",
  host: true,
  people: 1,
  countLabel: null,
  flash: false,
  onStart: () => {},
  onCancel: () => {},
  onExit: () => {},
};
const html = (patch: Partial<BoothStageProps> = {}) => renderToStaticMarkup(<BoothStage {...base} {...patch} />);

describe("BoothStage", () => {
  test("is pinned to the top and holds the preview before the shutter", () => {
    const out = html();
    expect(out).toContain("sticky top-0");
    expect(out.indexOf("booth-preview")).toBeLessThan(out.indexOf("booth-shutter"));
    expect(out).toContain("Take photo");
  });

  test("the shutter is at least 44px tall", () => {
    expect(html()).toMatch(/class="[^"]*\bh-12\b[^"]*"[^>]*data-testid="booth-shutter"/);
  });

  test("a group shot says so", () => {
    expect(html({ people: 3 })).toContain("Take photo for everyone");
  });

  test("counting: digit overlay, shutter disabled, Stop offered", () => {
    const out = html({ phase: "countdown", countLabel: "2" });
    expect(out).toContain('data-testid="booth-countdown"');
    expect(out).toMatch(/data-testid="booth-shutter"[^>]*disabled/);
    expect(out).toContain("Stop");
  });

  test("composing shows Developing and locks the shutter", () => {
    const out = html({ phase: "composing" });
    expect(out).toContain('data-testid="booth-developing"');
    expect(out).toMatch(/data-testid="booth-shutter"[^>]*disabled/);
  });

  test("error is announced", () => {
    expect(html({ phase: "error" })).toContain('role="alert"');
  });

  test("a guest sees the wait note, no shutter, and can leave", () => {
    const out = html({ host: false });
    expect(out).not.toContain("booth-shutter");
    expect(out).toContain("The host starts the countdown.");
    expect(out).toContain("Leave");
    expect(html()).toContain("Close studio");
  });

  test("the flash overlay is hidden from assistive tech", () => {
    expect(html({ flash: true })).toContain("bg-white/90");
    expect(html()).not.toContain("bg-white/90");
  });
});
