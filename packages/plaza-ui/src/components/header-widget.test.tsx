import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { HeaderWidgetTrigger, headerWidgetRow } from "./header-widget";
import { ProgressDonut } from "./progress-donut";

describe("HeaderWidgetTrigger", () => {
  test("is a labelled button with a 44px hit area and a dot or a count", () => {
    const dot = renderToStaticMarkup(<HeaderWidgetTrigger label="Radio, playing" dot="live" />);
    expect(dot).toContain('aria-label="Radio, playing"');
    expect(dot).toContain("after:-inset-1.5");
    expect(dot).toContain('data-tone="live"');
    expect(dot).toContain("motion-safe:animate-pulse");

    const count = renderToStaticMarkup(<HeaderWidgetTrigger label="Lobby" count={12} dot="online" />);
    expect(count).toContain(">9+<");
    expect(count).not.toContain("header-widget-dot");
  });

  test("list rows use a background, never a divider line", () => {
    expect(headerWidgetRow()).not.toMatch(/border|divide/);
    expect(headerWidgetRow(true)).toContain("bg-layer-1");
  });
});

describe("ProgressDonut", () => {
  const arc = (html: string) => /<circle[^>]*data-slot="progress-donut-arc"[^>]*>/.exec(html)![0];

  test("empties with the time left, glides between ticks and steps under reduced motion", () => {
    const full = renderToStaticMarkup(<ProgressDonut value={1} size={40} tone="focus" />);
    const half = renderToStaticMarkup(<ProgressDonut value={0.5} size={40} tone="focus" />);
    const radius = (40 - 4) / 2;
    expect(Number(/stroke-dashoffset="([\d.]+)"/.exec(arc(full))![1])).toBe(0);
    expect(Number(/stroke-dashoffset="([\d.]+)"/.exec(arc(half))![1])).toBeCloseTo(Math.PI * radius, 3);
    expect(arc(half)).toContain("duration-1000");
    expect(arc(half)).toContain("motion-reduce:transition-none");
  });

  test("colours the arc by state and clamps out-of-range values", () => {
    for (const [tone, token] of [
      ["focus", "--txt-accent-primary"],
      ["break", "--txt-success-primary"],
      ["paused", "--txt-warning-primary"],
    ] as const)
      expect(arc(renderToStaticMarkup(<ProgressDonut value={0.3} size={20} tone={tone} />))).toContain(token);
    const over = renderToStaticMarkup(<ProgressDonut value={3} size={20} tone="focus" />);
    expect(Number(/stroke-dashoffset="([\d.]+)"/.exec(arc(over))![1])).toBe(0);
  });
});
