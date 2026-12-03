/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Pemilih orang dan rentang. Isi pemilih orang datang dari server (lingkup KPI),
 * jadi tak ada yang ditawari orang di luar jangkauannya.
 */

import { useTranslation } from "@plane/i18n";
import { Avatar, CustomSearchSelect } from "@plane/ui";
import { cn, getDate, getFileURL } from "@plane/utils";
import { DateRangeDropdown } from "@/components/dropdowns/date-range";
import type { TKpiScopeOptions } from "@/services/kinerja.service";
import type { TDayRange } from "./laporan-progres";
import { toDay, weekRange } from "./laporan-progres";

type TMemberPickerProps = {
  options: TKpiScopeOptions | undefined;
  value: string;
  onChange: (memberId: string) => void;
};

export function MemberPicker({ options, value, onChange }: TMemberPickerProps) {
  const { t } = useTranslation();
  if (!options) return null;
  const people = [
    { id: options.self.id, display_name: options.self.display_name, avatar_url: null },
    ...options.people,
  ];
  // Staf hanya punya dirinya: tidak ada yang bisa dipilih, jadi tidak ada pemilih.
  if (people.length <= 1) return null;

  const current = people.find((p) => p.id === value) ?? people[0];
  return (
    <CustomSearchSelect
      ariaLabel={t("laporan_progres.member_label")}
      value={current.id}
      label={<span className="truncate text-13 font-medium">{current.display_name}</span>}
      options={people.map((p) => ({
        value: p.id,
        query: p.display_name,
        content: (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar name={p.display_name} src={getFileURL(p.avatar_url ?? "")} size="sm" />
            <span className="truncate">{p.display_name}</span>
          </div>
        ),
      }))}
      onChange={onChange}
      noResultsMessage={t("kinerja.scope.no_results")}
      maxHeight="lg"
      buttonClassName="max-w-[16rem] border border-subtle"
    />
  );
}

type TRangePickerProps = { range: TDayRange; onChange: (range: TDayRange) => void };

export function RangePicker({ range, onChange }: TRangePickerProps) {
  const { t } = useTranslation();
  const presets = [
    { key: "this", label: t("laporan_progres.range_this_week"), range: weekRange("this") },
    { key: "last", label: t("laporan_progres.range_last_week"), range: weekRange("last") },
  ] as const;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <fieldset
        aria-label={t("laporan_progres.range_label")}
        className="m-0 flex overflow-hidden rounded-button border border-subtle p-0 text-12"
      >
        {presets.map((preset) => {
          const isActive = preset.range.start === range.start && preset.range.end === range.end;
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(preset.range)}
              className={cn(
                "px-3 py-1.5 font-medium transition-colors sentuh:min-h-10",
                isActive
                  ? "bg-layer-transparent-active text-primary"
                  : "text-tertiary hover:bg-layer-transparent-hover hover:text-secondary"
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </fieldset>
      <DateRangeDropdown
        buttonVariant="border-with-text"
        className="h-8"
        value={{ from: getDate(range.start), to: getDate(range.end) }}
        placeholder={{ from: t("laporan_progres.range_placeholder"), to: t("laporan_progres.range_placeholder") }}
        mergeDates
        onSelect={(selected) => {
          if (selected?.from && selected.to) onChange({ start: toDay(selected.from), end: toDay(selected.to) });
        }}
      />
    </div>
  );
}
