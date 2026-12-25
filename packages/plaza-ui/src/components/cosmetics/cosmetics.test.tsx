import { readFileSync } from "node:fs";
import { COSMETICS, COSMETIC_DEFAULTS, COSMETIC_KINDS, type CosmeticKind } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { AppBackdrop, appBackground } from "./app-backdrop";
import { AvatarBorder } from "./avatar-border";
import { nameStyleCanvas } from "./name-style-canvas";
import { ProfileFrame } from "./profile-frame";
import { StyledName } from "./styled-name";

const css = ["cosmetics.css", "cosmetics-borders.css", "cosmetics-names.css", "cosmetics-backgrounds.css"]
  .map((file) => readFileSync(new URL(`./${file}`, import.meta.url), "utf8"))
  .join("\n");
const PREFIX: Record<CosmeticKind, string> = {
  border: "pz-border--",
  name_style: "pz-name--",
  card_style: "pz-card--",
  background: "pz-bg--",
};

describe("cosmetics.css", () => {
  for (const kind of COSMETIC_KINDS) {
    // A kind's default paints nothing (no wrapper), so it needs no class.
    test.each(COSMETICS[kind].map((def) => def.id).filter((id) => id !== COSMETIC_DEFAULTS[kind]))(
      `${kind} %s has a class`,
      (id) => {
        expect(css).toContain(`.${PREFIX[kind]}${id}`);
      },
    );
  }

  test("everything animated stops under reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
  });

  test("every art a border or background reads is generated", () => {
    const art = readFileSync(new URL("./cosmetics-art.css", import.meta.url), "utf8");
    for (const [, name] of css.matchAll(/var\(--pz-art-([\w-]+)\)/g)) expect(art, name).toContain(`--pz-art-${name}:`);
  });

  test("the animated flag matches the css: animated borders have a moving layer", () => {
    for (const def of COSMETICS.border.filter((d) => d.animated)) {
      expect(css, def.id).toMatch(new RegExp(`\\.pz-border--${def.id}::(before|after)[^}]*animation`));
    }
  });
});

describe("renderers", () => {
  test("AvatarBorder wraps in the ring class; none leaves the avatar alone", () => {
    expect(renderToStaticMarkup(<AvatarBorder border="flame">x</AvatarBorder>)).toContain("pz-border--flame");
    expect(renderToStaticMarkup(<AvatarBorder border="none">x</AvatarBorder>)).toBe("x");
  });

  test("StyledName carries its class and tag; plain adds none", () => {
    const html = renderToStaticMarkup(
      <StyledName nameStyle="neon" as="strong">
        Rina
      </StyledName>,
    );
    expect(html).toContain("<strong");
    expect(html).toContain("pz-name--neon");
    expect(renderToStaticMarkup(<StyledName nameStyle="plain">Rina</StyledName>)).not.toContain("pz-name");
  });

  test("ProfileFrame applies the card frame and background", () => {
    const html = renderToStaticMarkup(
      <ProfileFrame cardStyle="gold" background="dots">
        hi
      </ProfileFrame>,
    );
    expect(html).toContain("pz-card--gold");
    expect(html).toContain("pz-bg--dots");
    expect(
      renderToStaticMarkup(
        <ProfileFrame cardStyle="default" background="none">
          hi
        </ProfileFrame>,
      ),
    ).not.toContain("pz-");
  });

  test("wave letters split a name into words of letters and keep the plain text as the label", () => {
    const html = renderToStaticMarkup(<StyledName nameStyle="wave">Rina Pratama</StyledName>);
    expect(html).toContain('aria-label="Rina Pratama"');
    expect(html.match(/pz-ch/g)).toHaveLength(11);
    expect(html.match(/pz-w"/g)).toHaveLength(2);
  });

  test("a small avatar's border waits for a hover, a large one plays", () => {
    expect(
      renderToStaticMarkup(
        <AvatarBorder border="comet" size={28}>
          x
        </AvatarBorder>,
      ),
    ).toContain('data-live="hover"');
    expect(
      renderToStaticMarkup(
        <AvatarBorder border="comet" size={56}>
          x
        </AvatarBorder>,
      ),
    ).toContain('data-live="on"');
  });

  test("the canvas helper knows every styled name, and only those", () => {
    for (const def of COSMETICS.name_style) {
      expect(nameStyleCanvas(def.id) === null).toBe(def.id === "plain");
    }
  });
});

test("a chat bubble: classic and unknown ids leave the host's own bubble alone, the rest bring their colors", async () => {
  const { LOBBY_CHAT_BUBBLES } = await import("@plaza/contracts");
  const { chatBubbleProps } = await import("./chat-bubble");
  for (const style of ["classic", "from-2030", "", null, undefined]) expect(chatBubbleProps({ style })).toBeNull();
  for (const style of LOBBY_CHAT_BUBBLES.filter((id) => id !== "classic")) {
    const props = chatBubbleProps({ style, colour: "#4f8ef7", mine: true, tail: false })!;
    expect(props.className.split(" ")).toEqual(["pz-bubble", `pz-bubble--${style}`, "pz-bubble--mine"]);
    expect(props.style).toMatchObject({
      "--pzb-ink": expect.stringMatching(/^#/),
      "--pzb-p1": expect.stringMatching(/^#/),
    });
  }
  // A colour that is no colour never reaches the page.
  expect(chatBubbleProps({ style: "tint", colour: "url(x)" })!.style).toMatchObject({
    "--pzb-p1": expect.stringMatching(/^#[0-9a-f]{6}$/),
  });
});

describe("frame corners", () => {
  const css = ["cosmetics.css", "cosmetics-backgrounds.css"]
    .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  /** Every declaration of `property` in rules with exactly this selector among their list; the last one wins. */
  const rule = (selector: string, property: string) =>
    [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
      .filter(([, selectors]) => selectors!.split(/,(?![^(]*\))/).some((one) => one.trim() === selector))
      .flatMap(([, , body]) => new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`).exec(body!)?.[1] ?? [])
      .at(-1);
  /** Works a `calc()` of sums out in px, with the given custom properties. */
  const px = (value: string, vars: Record<string, string>): number => {
    let text = value;
    for (let i = 0; i < 9 && text.includes("var("); i++)
      text = text.replace(
        /var\((--[\w-]+)(?:,\s*([^()]+))?\)/g,
        (_, name: string, other: string) => vars[name] ?? other,
      );
    return text
      .replace(/calc|[()]/g, "")
      .split("+")
      .reduce((sum, part) => sum + Number.parseFloat(part) * (part.trim().endsWith("rem") ? 16 : 1), 0);
  };
  const inner = rule("[data-card-style]", "--pz-inner")!;

  test.each(COSMETICS.card_style.map((def) => def.id).filter((id) => id !== "default"))(
    "%s is as thick round the corner as along the edge, alone and on a background",
    (id) => {
      const width = rule(`[data-card-style="${id}"]`, "--pz-frame-w");
      expect(width).toMatch(/^[1-9]\d*px$/);
      // No place, a small tile, and the profile page's own numbers.
      for (const place of [
        {},
        { "--pz-round": "0.75rem", "--pz-rim": "0.625rem" },
        { "--pz-round": "1rem", "--pz-gap": "0.875rem", "--pz-rim": "0.75rem" },
      ] as Record<string, string>[]) {
        const vars: Record<string, string> = { "--pz-frame-w": width!, "--pz-inner": inner, ...place };
        const at = (selector: string, property: string) => px(rule(selector, property)!, vars);
        const child = at(".pz-card > *", "border-radius");
        expect(child).toBeGreaterThanOrEqual(12);
        expect(at(".pz-card", "border-radius") - child).toBe(at(".pz-card", "padding"));
        const line = at(".pz-card.pz-card--line", "border-radius");
        expect(line - child).toBe(at(".pz-card.pz-card--line", "padding"));
        expect(at(":where(.pz-bg:has(> .pz-card--line))", "border-radius") - line).toBe(
          at(".pz-bg:not(.pz-bg--none)", "padding"),
        );
        expect(at(":where(.pz-bg)", "border-radius") - child).toBe(at(".pz-bg:not(.pz-bg--none)", "padding"));
      }
      // The line and the shine take the frame's own corner.
      expect(rule(".pz-card::after", "border-radius")).toBe("inherit");
      expect(rule(".pz-card > .pz-line", "border-radius")).toBe("inherit");
      // Nothing sets a corner or a width of its own.
      expect(rule(`.pz-card--${id}`, "border-radius")).toBeUndefined();
      expect(rule(`.pz-card--${id}`, "--pz-frame-w")).toBeUndefined();
    },
  );
});

describe("the background behind the app", () => {
  test("only for someone who asked for it and wears one", () => {
    expect(appBackground({ background: "cyber" })).toBeNull();
    expect(appBackground({ background: "cyber", app_background: false })).toBeNull();
    expect(appBackground({ background: "none", app_background: true })).toBeNull();
    expect(appBackground({ background: "cyber", app_background: true })).toBe("cyber");
  });

  test("is one quiet layer: no input, nothing to read, a wash over it, still under reduced motion, not on paper", () => {
    const html = renderToStaticMarkup(<AppBackdrop background="rain" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html.match(/pz-bg--rain/g)).toHaveLength(1);
    expect(html).toContain("pz-app-wash");
    expect(css).toMatch(/\.pz-app-bg \{[^}]*contain: strict;[^}]*pointer-events: none;/);
    expect(css).toMatch(/@media print \{\s*\.pz-app-bg \{\s*display: none;/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.pz-bg::before,[^@]*animation: none !important;/);
  });
});
