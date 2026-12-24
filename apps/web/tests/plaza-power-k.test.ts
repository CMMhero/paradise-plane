/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: perintah Plaza di Power K
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Daftar perintah diturunkan dari daftar Plaza sendiri (`@plaza/ui/nav`), jadi
 * tes ini gagal bila ada area, halaman, tab, game, atau aksi Plaza yang tidak
 * punya perintah di palet, atau bila aturan fitur-nya beda dari sidebar.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { plazaActions, plazaDestinations, plazaNav, plazaNavFor } from "@plaza/ui/nav";
import {
  plazaCommandSpecs,
  plazaDestinationName,
  plazaHref,
  plazaKeySlug,
} from "@/components/power-k/config/navigation/plaza-model";

const locale = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../../packages/i18n/src/locales/en/${file}.json`, import.meta.url), "utf8")) as {
    power_k?: { plaza_actions: Record<string, string>; plaza: { go_to: string } };
    plaza?: { nav: Record<string, string>; destinations: Record<string, string> };
  };
const powerK = locale("power-k").power_k!;
const plaza = locale("paradise").plaza!;

const all = plazaCommandSpecs(undefined);
const text = (key: string) => all.find((s) => s.key === key)!.keywords.join(" ");

describe("Plaza commands in Power K", () => {
  const ids = all.map((spec) => spec.id);

  it("has a command for every area, page, tab, game and action Plaza lists", () => {
    for (const area of plazaNav)
      expect(
        all.some((s) => s.kind === "destination" && s.key === area.key),
        area.key
      ).toBe(true);
    for (const item of plazaDestinations) expect(ids, item.key).toContain(`plaza_${plazaKeySlug(item.key)}`);
    for (const item of plazaActions) expect(ids, item.key).toContain(`plaza_do_${plazaKeySlug(item.key)}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers what the person asked for", () => {
    const keys = new Set(all.map((s) => s.key));
    for (const key of [
      "arena.leaderboard",
      "arena.xp",
      "games",
      "games.kata-pipa",
      "games.fitting-fit",
      "collection.cards",
      "collection.awards",
      "collection.character",
      "collection.open",
      "collection.shop",
      "collection.wrapped",
      "focus",
      "lobby",
      "radio",
      "display",
      "profile",
      "profile.edit",
      "claim-daily-pack",
      "edit-look",
      "start-focus",
      "toggle-radio",
      "set-status",
      "lobby-changelog",
    ])
      expect(keys, key).toContain(key);
  });

  it("shows only what the sidebar shows for the same features", () => {
    for (const features of [undefined, [], ["radio"], ["arena", "games"], ["lobby", "profiles"]]) {
      const areas = new Set(plazaNavFor(features).map((item) => item.key));
      const shown = plazaCommandSpecs(features);
      // Nothing is offered for an area the sidebar hides, and every visible area has its own entry.
      for (const spec of shown)
        if (spec.area) expect(areas.has(spec.area) || spec.area === "collection", spec.id).toBe(true);
      for (const area of areas)
        expect(
          shown.some((s) => s.key === area),
          String(area)
        ).toBe(true);
    }
    expect(plazaCommandSpecs([])).toEqual([]);
    expect(plazaCommandSpecs(["radio"]).map((s) => s.key)).toEqual(["radio", "toggle-radio"]);
  });

  it("gives actions without a page of their own an API or a place to land", () => {
    const toggle = all.find((s) => s.key === "toggle-radio");
    expect(toggle?.run).toBe("toggle-radio");
    expect(toggle?.path).toBe("/radio");
    expect(all.find((s) => s.key === "edit-look")?.path).toBe("/lobby?open=look");
    expect(all.find((s) => s.key === "claim-daily-pack")?.path).toBe("/collection");
  });

  it("has an English title for every action and the go-to template", () => {
    expect(powerK.plaza.go_to).toContain("{name}");
    for (const spec of all.filter((s) => s.kind === "action"))
      expect(powerK.plaza_actions[plazaKeySlug(spec.key)], spec.key).toBeTruthy();
  });

  it("translates the names that are not plain proper nouns, and the rest fall back to Plaza's own", () => {
    for (const spec of all.filter((s) => s.kind === "destination" && s.key !== s.area)) {
      const translated = plaza.destinations[plazaKeySlug(spec.key)];
      if (translated === undefined) {
        // Left to Plaza's English label on purpose: games, XP, SAP Lab, Wrapped and the like.
        expect(spec.label, spec.key).not.toBe("");
      } else {
        expect(translated, spec.key).not.toBe("");
      }
    }
    for (const area of plazaNav) expect(plaza.nav[area.key], area.key).toBeTruthy();
    expect(plaza.nav.collection).toBeTruthy();
  });

  it("gives search keywords and synonyms", () => {
    expect(text("arena.leaderboard")).toMatch(/ranking/);
    expect(text("collection.open")).toMatch(/booster/);
    expect(text("collection.character")).toMatch(/outfit/);
    expect(text("toggle-radio")).toMatch(/pause/);
    for (const spec of all) expect(spec.keywords.length, spec.id).toBeGreaterThan(1);
  });

  it("builds titles and links", () => {
    expect(plazaHref("acme", "/arena?tab=xp")).toBe("/acme/plaza/arena?tab=xp");
    expect(plazaDestinationName("Arena", "Leaderboard", false)).toBe("Arena: Leaderboard");
    expect(plazaDestinationName("Arena", "Arena", true)).toBe("Arena");
    expect(plazaDestinationName("Profile", "Edit profile", false)).toBe("Edit profile");
  });
});
