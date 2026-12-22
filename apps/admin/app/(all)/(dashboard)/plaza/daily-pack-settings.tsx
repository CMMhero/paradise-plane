/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza daily free pack, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { InstancePlazaPacksService } from "@plane/services";
import type { TPlazaDailyPack, TPlazaPackKind } from "@plane/types";
import { ToggleSwitch } from "@plane/ui";
// components
import { SettingRow } from "@/components/common/paradise";
// local
import {
  CATEGORY_OPTIONS,
  PACK_TIERS,
  categoryFromValue,
  errorText,
  packLine,
  tierOf,
  tierOptionLabel,
} from "./pack-tiers";

const service = new InstancePlazaPacksService();

const TEXT = {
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

function Editor() {
  const { data, error, isLoading, mutate } = useSWR<TPlazaDailyPack>("PLAZA_DAILY_PACK", () => service.daily());
  const [draft, setDraft] = useState<Partial<TPlazaDailyPack>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <p className="text-13 text-tertiary">{TEXT.loading}</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-13 text-danger-primary" role="alert">
          {errorText(error) ?? TEXT.not_saved}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void mutate()}>
          {TEXT.retry}
        </Button>
      </div>
    );
  }

  const value: TPlazaDailyPack = { ...data, ...draft };
  const dirty = (Object.keys(draft) as (keyof TPlazaDailyPack)[]).some((k) => draft[k] !== data[k]);
  const change = (patch: Partial<TPlazaDailyPack>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setMessage(null);
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await mutate(await service.updateDaily(draft), { revalidate: false });
      setDraft({});
      setMessage(TEXT.saved);
    } catch (e) {
      setMessage(errorText(e) ?? TEXT.not_saved);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="divide-y divide-subtle rounded-card border border-subtle">
        <SettingRow
          title={TEXT.enabled.title}
          description={TEXT.enabled.help}
          control={
            <ToggleSwitch value={value.enabled} onChange={() => change({ enabled: !value.enabled })} size="sm" />
          }
        />
        <SettingRow
          title={TEXT.tier.title}
          description={TEXT.tier.help}
          note={
            <div className="text-11 text-tertiary">
              {packLine(value.base_tier, value.base_category)}. {tierOf(value.base_tier).hint}.
            </div>
          }
          control={
            <select
              aria-label={TEXT.tier.title}
              value={value.base_tier}
              onChange={(e) => change({ base_tier: e.target.value as TPlazaPackKind })}
              className="rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
            >
              {PACK_TIERS.map((t) => (
                <option key={t.kind} value={t.kind}>
                  {tierOptionLabel(t)} ({t.rank})
                </option>
              ))}
            </select>
          }
        />
        <SettingRow
          title={TEXT.category.title}
          description={TEXT.category.help}
          control={
            <select
              aria-label={TEXT.category.title}
              value={value.base_category ?? ""}
              onChange={(e) => change({ base_category: categoryFromValue(e.target.value) })}
              className="rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          }
        />
        <SettingRow
          title={TEXT.streak.title}
          description={TEXT.streak.help}
          control={
            <ToggleSwitch
              value={value.streak_bonus}
              onChange={() => change({ streak_bonus: !value.streak_bonus })}
              size="sm"
            />
          }
        />
        <SettingRow
          title={TEXT.notify.title}
          description={TEXT.notify.help}
          control={<ToggleSwitch value={value.notify} onChange={() => change({ notify: !value.notify })} size="sm" />}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="sm" onClick={() => void save()} loading={saving} disabled={!dirty || saving}>
          {TEXT.save}
        </Button>
        <output className="text-13 text-secondary">{message}</output>
      </div>
    </div>
  );
}

export function DailyPackSettings({ enabled }: { enabled: boolean }) {
  if (!enabled) return <p className="text-13 text-tertiary">{TEXT.off}</p>;
  return <Editor />;
}
