/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Dua tabel laporan, urutannya sama dengan sheet "Ringkasan" dan "Work Items"
 * di berkas xlsx. Tabel menggulir ke samping di dalam wadahnya.
 */

import { Fragment } from "react";
import Link from "next/link";
import { useTranslation } from "@plane/i18n";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@plane/propel/table";
import type { TProgressReportGroup } from "@plane/types";
import { cn } from "@plane/utils";
import { formatDay } from "@/components/dashboard-divisi/laporan";
import { shortDay } from "./laporan-progres";

const STATUS_CLASS: Record<TProgressReportGroup["status"], string> = {
  done: "bg-success-subtle text-success-primary",
  in_progress: "bg-accent-subtle text-accent-primary",
};

const frame = "max-w-full min-w-0 overflow-hidden rounded-card border border-subtle bg-layer-1";

export function SummaryTable({ groups }: { groups: TProgressReportGroup[] }) {
  const { t, currentLocale } = useTranslation();
  const total = groups.reduce((sum, g) => sum + g.item_count, 0);

  return (
    <div className={frame}>
      <Table aria-label={t("laporan_progres.summary_title")} className="min-w-[44rem]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">{t("laporan_progres.col_no")}</TableHead>
            <TableHead>{t("laporan_progres.col_project")}</TableHead>
            <TableHead>{t("laporan_progres.col_description")}</TableHead>
            <TableHead className="whitespace-nowrap">{t("laporan_progres.col_period")}</TableHead>
            <TableHead>{t("laporan_progres.col_status")}</TableHead>
            <TableHead className="text-right">{t("laporan_progres.col_items")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group, index) => (
            <TableRow key={group.name} className="border-b border-subtle align-top">
              <TableCell className="text-tertiary">{index + 1}</TableCell>
              <TableCell className="font-medium [overflow-wrap:anywhere] text-primary">{group.name}</TableCell>
              <TableCell className="[overflow-wrap:anywhere] text-secondary">{group.description}</TableCell>
              <TableCell className="whitespace-nowrap text-secondary">
                {formatDay(group.period_start, currentLocale)} - {formatDay(group.period_end, currentLocale)}
              </TableCell>
              <TableCell>
                <span className={cn("rounded-full px-2 py-0.5 text-11 font-medium", STATUS_CLASS[group.status])}>
                  {t(`laporan_progres.status_${group.status}`)}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">{group.item_count}</TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-layer-2 font-medium">
            <TableCell colSpan={5}>{t("laporan_progres.total")}</TableCell>
            <TableCell className="text-right tabular-nums">{total}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

export function WorkItemsTable({ workspaceSlug, groups }: { workspaceSlug: string; groups: TProgressReportGroup[] }) {
  const { t } = useTranslation();
  // Nomor berjalan lintas grup, seperti di sheet: tiap grup mulai setelah baris grup sebelumnya.
  const offsets = groups.map((_, i) => groups.slice(0, i).reduce((sum, g) => sum + g.rows.length, 0));

  return (
    <div className={frame}>
      <Table aria-label={t("laporan_progres.items_title")} className="min-w-[52rem]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">{t("laporan_progres.col_no")}</TableHead>
            <TableHead className="w-16">{t("laporan_progres.col_date")}</TableHead>
            <TableHead>{t("laporan_progres.col_title")}</TableHead>
            <TableHead>{t("laporan_progres.col_detail")}</TableHead>
            <TableHead>{t("laporan_progres.col_source")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group, groupIndex) => (
            <Fragment key={group.name}>
              <TableRow className="bg-layer-2">
                <TableCell colSpan={5} className="text-13 font-semibold [overflow-wrap:anywhere] text-primary">
                  {group.name}
                </TableCell>
              </TableRow>
              {group.rows.map((row, rowIndex) => {
                const number = offsets[groupIndex] + rowIndex + 1;
                return (
                  <TableRow key={`${group.name}:${number}`} className="border-b border-subtle align-top">
                    <TableCell className="text-tertiary">{number}</TableCell>
                    <TableCell className="whitespace-nowrap text-secondary">{shortDay(row.date)}</TableCell>
                    <TableCell className="font-medium [overflow-wrap:anywhere] text-primary">{row.title}</TableCell>
                    <TableCell className="[overflow-wrap:anywhere] text-secondary">{row.detail}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {row.items.map((item) => (
                          <Link
                            key={item.id}
                            href={`/${workspaceSlug}/browse/${item.ref}/`}
                            title={item.name}
                            className="rounded-sm bg-layer-3 px-1.5 py-0.5 font-code text-11 text-secondary hover:text-primary"
                          >
                            {item.ref}
                          </Link>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
