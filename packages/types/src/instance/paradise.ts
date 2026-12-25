/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: saklar fitur di God Mode
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** Saklar "0"/"1" milik Paradise. Cermin `SAKLAR_BAWAAN` di apps/api/plane/utils/saklar_instance.py. */
export type TInstanceParadiseToggleKeys =
  | "ENABLE_DEADLINE_REMINDER"
  | "ENABLE_CHAT_EMAIL"
  | "ENABLE_GOOGLE_CALENDAR_SYNC"
  | "ENABLE_TUGAS_KE_DM"
  | "HIERARKI_GERBANG_TUGAS"
  | "AUTO_START_DATE_ON_START"
  | "AUTO_DUE_DATE_ON_DONE"
  | "ENABLE_EMAIL_BATCH"
  | "ENABLE_EMAIL_THREADING"
  | "ENABLE_EMAIL_ACTIVE_ONLY"
  | "ENABLE_ADMIN_RETENTION_EMAIL"
  | TInstanceParadiseModuleKeys;

/** Saklar modul selalu `ENABLE_<NAMA MODUL>`, sama seperti `MODUL_APLIKASI` di server. */
export type TInstanceParadiseModuleKeys = `ENABLE_${Uppercase<TParadiseModule>}`;

/** Setelan angka milik Paradise. Cermin `SETELAN_ANGKA` di saklar_instance.py. */
export type TInstanceParadiseNumberKeys =
  | "CHAT_EMAIL_QUIET_MINUTES"
  | "CHAT_EMAIL_INTERVAL_MINUTES"
  | "LOGIN_HISTORY_RETENTION_DAYS"
  | "ADMIN_RETENTION_EMAIL_INTERVAL_DAYS"
  | "TRASH_RETENTION_DAYS"
  | "DASHBOARD_PERHATIAN_PERSEN"
  | "DASHBOARD_KRITIS_PERSEN"
  | "AUTO_ARCHIVE_DONE_DAYS"
  | "DUE_DATE_ON_EARLY_DONE"
  | "OVERDUE_GRACE_DAYS"
  | "DASHBOARD_ON_TIME_WINDOW_DAYS"
  | "CHAT_DELETE_WINDOW_HOURS"
  | "EMAIL_BATCH_DELAY_MINUTES"
  | "EMAIL_ACTIVE_DAYS";

export type TInstanceGoogleCalendarConfigurationKeys = "GOOGLE_CALENDAR_CLIENT_ID" | "GOOGLE_CALENDAR_CLIENT_SECRET";

/** Paradise Plaza: HMAC key for /api/internal/plaza/ (paradise/PLAZA.md). */
export type TInstancePlazaConfigurationKeys =
  | "PLAZA_ENABLED"
  | "PLAZA_KEY_ID"
  | "PLAZA_SECRET"
  | "PLAZA_BASE_URL"
  | "PLAZA_INTERNAL_URL"
  | TInstancePlazaFeatureConfigurationKeys;

/** `GET`/`PUT /api/instances/plaza/kata-pipa-answers/`. `custom` is false while Plaza uses its built-in list. */
export type TKataPipaAnswers = { words: string[]; custom: boolean };

/** Plaza features an admin can turn off ("1" on, "0" off). Home is always on. Mirrors `KUNCI_FITUR` in plane/plaza/fitur.py. */
export type TPlazaFeature = "arena" | "games" | "sap-lab" | "focus" | "lobby" | "radio" | "display" | "profiles";

export type TInstancePlazaFeatureConfigurationKeys =
  | "PLAZA_FEATURE_ARENA"
  | "PLAZA_FEATURE_GAMES"
  | "PLAZA_FEATURE_SAP_LAB"
  | "PLAZA_FEATURE_FOCUS"
  | "PLAZA_FEATURE_LOBBY"
  | "PLAZA_FEATURE_RADIO"
  | "PLAZA_FEATURE_DISPLAY"
  | "PLAZA_FEATURE_PROFILES";

export type TInstanceParadiseConfigurationKeys =
  | TInstanceParadiseToggleKeys
  | TInstanceParadiseNumberKeys
  | TInstanceGoogleCalendarConfigurationKeys
  | TInstancePlazaConfigurationKeys;

/** Modul aplikasi yang bisa dimatikan. Cermin `MODUL_APLIKASI` di saklar_instance.py. */
export type TParadiseModule =
  // Sidebar utama
  | "inbox"
  | "your_work"
  | "stickies"
  | "drafts"
  | "quick_links"
  | "departments"
  // Menu workspace
  | "dashboards"
  | "initiatives"
  | "views"
  | "analytics"
  | "chat"
  | "wiki"
  | "archives"
  // Tab project
  | "work_items"
  | "modules"
  | "pages"
  | "intake"
  | "approvals"
  // Fitur di dalam work item & setelan project
  | "time_tracking"
  | "estimates";

/**
 * Settings registry served by `GET /api/instances/settings/`. The server is the
 * only place that knows defaults, ranges, choices and which rules are sensitive;
 * God Mode renders whatever the registry says and never mirrors it.
 */
export type TInstanceSettingKind = "toggle" | "number" | "choice" | "time" | "day_list" | "weekday_set" | "timezone";

export type TInstanceSetting = {
  key: string;
  kind: TInstanceSettingKind;
  /** Always a string: "0"/"1", "30", "08:30", "-3,0,3", "1,2,3,4,5", "Asia/Jakarta". */
  default: string;
  value: string;
  /** Number kind only. */
  min: number | null;
  max: number | null;
  /** Choice kind only: the allowed integer values. */
  choices: number[] | null;
  /** Changing it needs the typed confirmation phrase and is written to the audit log. */
  sensitive: boolean;
};

export type TInstanceSettingsResponse = { settings: TInstanceSetting[] };

export type TInstanceSettingsUpdate = {
  values: Record<string, string>;
  /** Required by the server when a sensitive key changes. */
  confirm?: string;
};

/** Error body of `PATCH /api/instances/settings/`: per-key messages, or `confirm_required`. */
export type TInstanceSettingsError = {
  errors?: Record<string, string>;
  error?: string;
};

/** Plaza card pack kinds, smallest first (mini is XS, standard S, premium M, deluxe L, elite XL). Mirrors Plaza's pack kinds. */
export type TPlazaPackKind = "mini" | "standard" | "premium" | "deluxe" | "elite" | "god";

/** What a gift can hold: a card pack, or an item pack (Plaza 2.48), which has no category. */
export type TPlazaGiftKind = TPlazaPackKind | "wardrobe" | "gadget" | "style";

/** A pack's category: a Plaza collection id, or null for a Mixed pack. */
export type TPlazaPackCategory = string | null;

/** Org levels a gift can target. */
export type TPlazaPackLevel =
  | "staff"
  | "leader"
  | "supervisor"
  | "assistant_manager"
  | "manager"
  | "branch_manager"
  | "secretary"
  | "director";

/** `GET`/`PUT /api/instances/plaza/packs/daily/`. */
export type TPlazaDailyPack = {
  enabled: boolean;
  base_tier: TPlazaPackKind;
  base_category: TPlazaPackCategory;
  streak_bonus: boolean;
  notify: boolean;
};

/** `GET /api/instances/plaza/packs/options/`: the choices for the gift form. */
export type TPlazaPackOptions = {
  active_members: number;
  divisions: { id: string; name: string; emoji?: string | null; members: number }[];
  departments: { id: string; name: string; division: string | null; members: number }[];
  levels: { level: TPlazaPackLevel; members: number }[];
  members: { sub: string; name: string; division: string | null }[];
};

export type TPlazaPackRecipients =
  | { mode: "all" }
  | { mode: "org"; division_ids: string[]; department_ids: string[]; levels: TPlazaPackLevel[] }
  | { mode: "members"; subs: string[] };

/** Body of the gift and preview calls. `gift_id` is made once per form and reused on retries. */
export type TPlazaPackGift = {
  gift_id: string;
  recipients: TPlazaPackRecipients;
  kind: TPlazaGiftKind;
  /** Omitted or null: a Mixed pack. */
  category?: TPlazaPackCategory;
  count: number;
  message?: string;
};

export type TPlazaPackGiftPreview = {
  recipients: number;
  total_packs: number;
  kind: TPlazaGiftKind;
  category?: TPlazaPackCategory;
  count: number;
  sample: { sub: string; name: string }[];
  skipped: number;
  already_sent: boolean;
};

export type TPlazaPackGiftResult = {
  gift_id: string;
  recipients: number;
  total_packs: number;
  created: number;
  already_sent: boolean;
};

export type TPlazaPackGiftRecord = {
  id: string;
  sent_by: { sub: string; name: string };
  kind: TPlazaGiftKind;
  category?: TPlazaPackCategory;
  count: number;
  message: string | null;
  audience: string;
  recipients: number;
  total_packs: number;
  created_at: string;
};

/** Plaza collectibles catalog categories (God Mode > Plaza > Collectibles). Mirrors Plaza's `CATALOG_CATEGORIES`. */
export type TPlazaCatalogCategoryId =
  | "cards"
  | "border"
  | "name_style"
  | "card_style"
  | "background"
  | "lobby"
  | "achievements"
  | "trophies"
  | "covers"
  | "stickers"
  | "packs"
  | "season_rewards"
  | "level_rewards"
  | "daily";

export type TPlazaCatalogRarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

/** One collectible. `owned_by`/`owned_pct` are null when ownership is not countable per member. */
export type TPlazaCatalogItem = {
  id: string;
  category: TPlazaCatalogCategoryId;
  group: string | null;
  series: string | null;
  name: string;
  rarity: TPlazaCatalogRarity | null;
  tier: string | null;
  requirement: string;
  released: boolean;
  hidden: boolean;
  animated: boolean;
  owned_by: number | null;
  owned_pct: number | null;
  emoji: string | null;
  note: string | null;
  card: {
    no: number;
    art: string;
    collection: string;
    finishes: { finish: string; owned_by: number }[];
  } | null;
  tiers: { tier: number; threshold: number; owned_by: number }[];
  pack: {
    tier: string;
    size: number;
    rates: Record<string, number>;
    finish: Record<string, number>;
    floor: TPlazaCatalogRarity;
    guaranteed: { slots: number; rarity: TPlazaCatalogRarity } | null;
    hint: string;
  } | null;
};

export type TPlazaCatalogCategory = {
  id: TPlazaCatalogCategoryId;
  label: string;
  total: number;
  released: number;
  counted: number;
  nobody: number;
  /** Mean share of active members owning each released, countable item, 0 to 1. */
  average_pct: number;
};

/** `GET /api/instances/plaza/catalog/?category=`. Counts are cached for `cache_seconds` by Plaza. */
export type TPlazaCatalog = {
  generated_at: string;
  cache_seconds: number;
  active_members: number;
  categories: TPlazaCatalogCategory[];
  series: { id: string; name: string; released: boolean; collections: { id: string; name: string; cards: number }[] }[];
  items: TPlazaCatalogItem[];
};
