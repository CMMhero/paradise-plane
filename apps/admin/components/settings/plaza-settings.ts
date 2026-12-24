/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: what is on the God Mode Plaza page, as data
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Integrations > Paradise Plaza is not a registry tab: its controls are written by
 * hand (app/(all)/(dashboard)/plaza). This file lists every one of them with its
 * name, help text and DOM anchor, so the page puts the anchors on the controls and
 * the command palette finds them from the same list. tests/plaza-settings.test.ts
 * fails when the page gains a feature flag or section that is not listed here.
 */

import type { TGodmodeStrings } from "@/app/i18n/godmode";

type TPlazaStrings = TGodmodeStrings["settings"]["plaza"];

/** The Plaza feature flags in the form's order; same keys as `KUNCI_FITUR` in plane/plaza/fitur.py. */
export const PLAZA_FEATURE_FLAGS = [
  { key: "arena", config: "PLAZA_FEATURE_ARENA" },
  { key: "games", config: "PLAZA_FEATURE_GAMES" },
  { key: "sap-lab", config: "PLAZA_FEATURE_SAP_LAB" },
  { key: "focus", config: "PLAZA_FEATURE_FOCUS" },
  { key: "lobby", config: "PLAZA_FEATURE_LOBBY" },
  { key: "radio", config: "PLAZA_FEATURE_RADIO" },
  { key: "display", config: "PLAZA_FEATURE_DISPLAY" },
  { key: "profiles", config: "PLAZA_FEATURE_PROFILES" },
] as const;

/** Words of the daily pack editor (daily-pack-settings.tsx). */
export const DAILY_PACK_TEXT = {
  off: "Turn Plaza on and save the settings above to set the daily pack.",
  loading: "Loading the daily pack from Plaza",
  retry: "Try again",
  not_saved: "Not saved.",
  saved: "Saved.",
  save: "Save",
  enabled: { title: "Daily free pack", help: "Every active member can open one free pack a day." },
  tier: { title: "Base pack size", help: "The size of the daily pack." },
  category: { title: "Base category", help: "The collection the daily pack draws from. Mixed draws from all of them." },
  streak: { title: "Streak bonus", help: "A longer daily streak upgrades the pack." },
  notify: { title: "Daily reminder", help: "Notify members when their free pack is ready." },
};

/** The sections of the page below the connection card. */
export const PLAZA_SECTION_TEXT = {
  daily: { title: "Daily free pack", help: "The free card pack every active member can open once a day." },
  collection: {
    title: "Collection and pack opening",
    help: "The real Plaza Collection, item shop and pack opening on a pretend member. Nothing is saved.",
  },
  gifts: {
    title: "Gift packs",
    help: "Send card or item packs to all members, to an organization group, or to chosen people.",
  },
  simulation: {
    title: "Pack odds",
    help: "Open thousands of pretend card packs at once and compare what comes out with the odds. Nothing is saved.",
  },
  catalog: {
    title: "Who owns what",
    help: "Every card, border, style, background, look part, badge, trophy, cover and pack in Plaza, with the members who own it.",
  },
};

/** Classes for a control a palette link scrolls to: the same highlight as a registry row. */
export const PLAZA_ANCHOR_CLASS =
  "scroll-mt-20 rounded-card transition-colors duration-500 data-[highlight=true]:bg-accent-subtle";

/** DOM id of a Plaza control; the palette links to `/integrations/plaza/#<anchor>`. */
export const plazaAnchor = (id: string): string => `setting-plaza-${id}`;

export type TPlazaSetting = {
  /** `enabled`, `feature-arena`, `daily-tier`; the anchor is `plazaAnchor(id)`. */
  id: string;
  /** Which part of the page: the card (connection and features), or one of the sections. */
  section: "card" | "answers" | "daily" | "collection" | "gifts" | "simulation" | "catalog";
  title: string;
  description: string;
  /** Searchable but not shown: the config key, synonyms. */
  keywords: string[];
};

const card = (id: string, title: string, description: string, keywords: string[]): TPlazaSetting => ({
  id,
  section: "card",
  title,
  description,
  keywords,
});
const daily = (id: string, text: { title: string; help: string }, keywords: string[]): TPlazaSetting => ({
  id: `daily-${id}`,
  section: "daily",
  title: text.title,
  description: text.help,
  keywords: ["daily pack", ...keywords],
});

/** Every control and section of the Plaza page, in page order. */
export function plazaSettings(t: TPlazaStrings): TPlazaSetting[] {
  return [
    card("card", t.card_title, t.card_help, ["connection", "hmac", "plaza key", "credentials", "integration"]),
    card("enabled", t.enabled, t.enabled_help, [
      "PLAZA_ENABLED",
      "main switch",
      "on",
      "off",
      "connect",
      "turn on plaza",
    ]),
    card("key-id", t.key_id, t.card_help, ["PLAZA_KEY_ID", "key", "hmac", "credentials"]),
    card("secret", t.secret, t.card_help, ["PLAZA_SECRET", "password", "token", "hmac", t.generate, "credentials"]),
    card("base-url", t.base_url, t.base_url_help, ["PLAZA_BASE_URL", "address", "link", "domain"]),
    card("internal-url", t.internal_url, t.internal_url_help, ["PLAZA_INTERNAL_URL", "docker", "network", "address"]),
    card("features", t.features_title, t.features_help, ["feature flags", "switches", "hide", "sidebar"]),
    ...PLAZA_FEATURE_FLAGS.map(({ key, config }) =>
      card(`feature-${key}`, `${t.features_title}: ${t.features[key].label}`, t.features[key].help, [
        config,
        "feature flag",
        "switch",
        key,
      ])
    ),
    {
      id: "answers",
      section: "answers",
      title: t.answers.title,
      description: t.answers.help,
      keywords: ["kata pipa", "words", "wordle", "spoilers", "daily game"],
    },
    {
      id: "daily",
      section: "daily",
      title: PLAZA_SECTION_TEXT.daily.title,
      description: PLAZA_SECTION_TEXT.daily.help,
      keywords: ["daily pack", "free pack", "cards"],
    },
    daily("enabled", { ...DAILY_PACK_TEXT.enabled, title: `${DAILY_PACK_TEXT.enabled.title}: on or off` }, [
      "on",
      "off",
      "switch",
    ]),
    daily("tier", DAILY_PACK_TEXT.tier, ["size", "pack size", "tier"]),
    daily("category", DAILY_PACK_TEXT.category, ["collection", "mixed", "type"]),
    daily("streak", DAILY_PACK_TEXT.streak, ["bonus", "upgrade", "days in a row"]),
    daily("notify", DAILY_PACK_TEXT.notify, ["reminder", "notification", "ready"]),
    {
      id: "collection",
      section: "collection",
      title: PLAZA_SECTION_TEXT.collection.title,
      description: PLAZA_SECTION_TEXT.collection.help,
      keywords: ["browse", "cards", "gacha", "open packs", "preview", "shop", "cosmetics", "studio", "simulation"],
    },
    {
      id: "gifts",
      section: "gifts",
      title: PLAZA_SECTION_TEXT.gifts.title,
      description: PLAZA_SECTION_TEXT.gifts.help,
      keywords: ["send packs", "give", "present", "reward", "cards", "wardrobe", "gadget", "style", "item pack"],
    },
    {
      id: "simulation",
      section: "simulation",
      title: PLAZA_SECTION_TEXT.simulation.title,
      description: PLAZA_SECTION_TEXT.simulation.help,
      keywords: ["simulation", "odds", "test packs", "open packs", "probability", "drop rates"],
    },
    {
      id: "catalog",
      section: "catalog",
      title: PLAZA_SECTION_TEXT.catalog.title,
      description: PLAZA_SECTION_TEXT.catalog.help,
      keywords: [
        "collectibles",
        "catalog",
        "cards",
        "borders",
        "styles",
        "badges",
        "trophies",
        "owners",
        "items",
        "cosmetics",
      ],
    },
  ];
}

/** Which section title a setting's breadcrumb ends with. */
export function plazaSectionTitle(t: TPlazaStrings, section: TPlazaSetting["section"]): string {
  switch (section) {
    case "card":
      return t.card_title;
    case "answers":
      return t.answers.title;
    case "daily":
      return PLAZA_SECTION_TEXT.daily.title;
    case "collection":
      return PLAZA_SECTION_TEXT.collection.title;
    case "gifts":
      return PLAZA_SECTION_TEXT.gifts.title;
    case "simulation":
      return PLAZA_SECTION_TEXT.simulation.title;
    case "catalog":
      return PLAZA_SECTION_TEXT.catalog.title;
  }
}
