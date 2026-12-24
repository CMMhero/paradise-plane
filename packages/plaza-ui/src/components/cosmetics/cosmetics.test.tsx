import { readFileSync } from "node:fs";
import { COSMETICS, COSMETIC_DEFAULTS, COSMETIC_KINDS, type CosmeticKind } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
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

test("a chat bubble: classic and unknown ids leave the host's own bubble alone, the rest bring their colours", async () => {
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
