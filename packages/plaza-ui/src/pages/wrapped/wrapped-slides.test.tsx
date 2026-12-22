import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { buildSlides, SLIDE_KINDS } from "./slides";
import { empty, full, withLife } from "./wrapped-fixtures";
import { SlideBody, type SlideFx } from "./wrapped-slides";

const fx: SlideFx = { sound: () => {}, confetti: () => {} };
const render = (kind: (typeof SLIDE_KINDS)[number], stats = withLife, reduced = false) =>
  renderToStaticMarkup(<SlideBody kind={kind} stats={stats} reduced={reduced} fx={fx} />);

describe("every slide renders", () => {
  test("each slide of a full year renders text without throwing, in both motion modes", () => {
    for (const kind of buildSlides(withLife)) {
      for (const reduced of [false, true]) expect(render(kind, withLife, reduced).length, kind).toBeGreaterThan(20);
    }
  });

  test("the work slides show the division, status bars and approvals", () => {
    expect(render("org")).toContain("Maintenance");
    expect(render("org")).toContain("#2 of 5");
    const work = render("work");
    for (const label of ["Backlog", "To do", "In progress", "Done", "Cancelled"]) expect(work).toContain(label);
    expect(render("approvals")).toContain("times you asked for a sign-off");
    expect(render("approvals")).toContain("answered in 3 h on average");
    expect(render("rhythm")).toContain("Wednesdays were your day");
    expect(render("bookends")).toContain("PMP-3");
  });

  test("the Plaza and all stats slides show their figures", () => {
    expect(render("plaza")).toContain("Focus blocks");
    const all = render("all");
    expect(all).toContain("Task XP");
    expect(all).toContain("Operations");
  });

  test("without work the work slides render nothing instead of breaking", () => {
    const bare = { ...withLife, space_work: null };
    for (const kind of ["org", "work", "bookends", "approvals", "rhythm"] as const) expect(render(kind, bare)).toBe("");
    expect(render("all", bare)).toContain("Plaza");
    expect(render("all", empty)).not.toContain("wr-all-grid");
    expect(render("persona", full)).toContain("Steady Hand");
  });
});
