/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: every Plaza setting is findable in the command palette
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * The Plaza page is written by hand, so this keeps three things in step: the list
 * (components/settings/plaza-settings.ts), the controls on the page (their anchors) and the
 * palette index built from the list.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { settingsStrings } from "@/app/i18n/godmode-settings";
import { buildPaletteEntries, searchPalette } from "@/components/command-palette/entries";
import { PLAZA_FEATURE_FLAGS, plazaAnchor, plazaSettings } from "@/components/settings/plaza-settings";

const t = settingsStrings.plaza;
const list = plazaSettings(t);
const entries = buildPaletteEntries(settingsStrings);
const source = (file: string) =>
  readFileSync(new URL(`../app/(all)/(dashboard)/plaza/${file}`, import.meta.url), "utf8");
const page = source("page.tsx");
const form = source("form.tsx");
const daily = source("daily-pack-settings.tsx");

describe("Plaza page settings list", () => {
  it("names every feature flag the strings know, with its config key", () => {
    expect(new Set(PLAZA_FEATURE_FLAGS.map((f) => f.key))).toEqual(new Set(Object.keys(t.features)));
    for (const { key, config } of PLAZA_FEATURE_FLAGS)
      expect(config).toBe(`PLAZA_FEATURE_${key.toUpperCase().replace("-", "_")}`);
  });

  it("has a name and help text for each, and no id twice", () => {
    for (const item of list) {
      expect(item.title, item.id).not.toBe("");
      expect(item.description, item.id).not.toBe("");
    }
    expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
  });

  it("covers the switch, the keys, the URLs, every flag, the daily pack and the sections", () => {
    const ids = list.map((i) => i.id);
    for (const id of [
      "enabled",
      "key-id",
      "secret",
      "base-url",
      "internal-url",
      "features",
      ...PLAZA_FEATURE_FLAGS.map((f) => `feature-${f.key}`),
      "answers",
      "daily",
      "daily-enabled",
      "daily-tier",
      "daily-category",
      "daily-streak",
      "daily-notify",
      "collection",
      "gifts",
      "simulation",
      "catalog",
    ])
      expect(ids).toContain(id);
  });

  it("is anchored on the page: every id is put on a control, and every section is listed", () => {
    const code = `${page}\n${form}\n${daily}`;
    for (const item of list) {
      const direct = code.includes(`plazaAnchor("${item.id}")`);
      const flag = item.id.startsWith("feature-") && form.includes("plazaAnchor(`feature-${key}`)");
      expect(direct || flag, item.id).toBe(true);
    }
    // A section added to the page without an entry in the list fails here.
    const sections = [...page.matchAll(/<Section\s+id=\{plazaAnchor\("([\w-]+)"\)\}/g)].map((m) => m[1]);
    expect(page.match(/<Section\b/g)).toHaveLength(sections.length);
    for (const id of sections)
      expect(
        list.some((i) => i.id === id),
        id
      ).toBe(true);
  });
});

const ids = (query: string, n = 5) =>
  searchPalette(entries, query)
    .slice(0, n)
    .map((m) => m.entry.id);

describe("Plaza settings in the palette", () => {
  it("has an entry per setting that jumps to the Plaza tab at its anchor", () => {
    for (const item of list) {
      const entry = entries.find((e) => e.id === `setting:plaza:${item.id}`);
      expect(entry?.href, item.id).toBe(`/integrations/plaza/#${plazaAnchor(item.id)}`);
      expect(entry?.path.slice(0, 2), item.id).toEqual([
        settingsStrings.menus.integrations.title,
        settingsStrings.tabs.integrations_plaza.title,
      ]);
    }
  });

  it("finds the main switch, the keys and the URLs by plain words and config keys", () => {
    expect(ids("plaza main switch")).toContain("setting:plaza:enabled");
    expect(ids("PLAZA_SECRET")[0]).toBe("setting:plaza:secret");
    expect(ids("plaza key id")).toContain("setting:plaza:key-id");
    expect(ids("internal address")[0]).toBe("setting:plaza:internal-url");
    expect(ids("PLAZA_BASE_URL")[0]).toBe("setting:plaza:base-url");
  });

  it("finds each feature flag", () => {
    expect(ids("PLAZA_FEATURE_LOBBY")).toContain("setting:plaza:feature-lobby");
    expect(ids("plaza radio feature")).toContain("setting:plaza:feature-radio");
    expect(ids("sap lab")).toContain("setting:plaza:feature-sap-lab");
  });

  it("finds the daily pack settings and the other sections", () => {
    expect(ids("daily pack streak")).toContain("setting:plaza:daily-streak");
    expect(ids("base pack size")).toContain("setting:plaza:daily-tier");
    expect(ids("browse collection")).toContain("setting:plaza:collection");
    expect(ids("gift packs")).toContain("setting:plaza:gifts");
    expect(ids("pack odds simulation")).toContain("setting:plaza:simulation");
    expect(ids("kata pipa words")).toContain("setting:plaza:answers");
  });
});
