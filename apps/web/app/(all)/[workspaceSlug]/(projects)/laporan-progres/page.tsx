/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Orang dan rentang tinggal di query string (member, start, end) supaya
 * tautannya membuka laporan yang sama. Server menyaring tugas menurut hak
 * lihat pembuat laporan; Claude hanya merangkum yang lolos saring itu.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams, useSearchParams } from "react-router";
import useSWR, { useSWRConfig } from "swr";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import type { TProgressReport } from "@plane/types";
import { Loader } from "@plane/ui";
// components
import { PageShell } from "@/components/common/page-shell";
import { PageHead } from "@/components/core/page-title";
import { formatDay } from "@/components/dashboard-divisi/laporan";
import { Section } from "@/components/kinerja/bagian";
import { deriveView, isWorking, weekRange } from "@/components/laporan-progres/laporan-progres";
import type { TDayRange } from "@/components/laporan-progres/laporan-progres";
import { MemberPicker, RangePicker } from "@/components/laporan-progres/pemilih";
import { SummaryTable, WorkItemsTable } from "@/components/laporan-progres/tabel";
// hooks
import { useInstance } from "@/hooks/store/use-instance";
// lib
import { saveFile } from "@/lib/save-file";
// services
import { KinerjaService } from "@/services/kinerja.service";
import type { TProgressReportError } from "@/services/laporan-progres.service";
import { LaporanProgresService } from "@/services/laporan-progres.service";

const laporanService = new LaporanProgresService();
const kinerjaService = new KinerjaService();
const POLL_MS = 3000;

function LaporanProgresPage() {
  const { t, currentLocale } = useTranslation();
  const { workspaceSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { mutate } = useSWRConfig();
  const { config } = useInstance();
  const [isLlmRefused, setIsLlmRefused] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const { data: scopes } = useSWR(
    workspaceSlug ? ["KINERJA_LINGKUP", workspaceSlug] : null,
    workspaceSlug ? () => kinerjaService.getScopes(workspaceSlug) : null,
    { revalidateOnFocus: false }
  );

  const member = searchParams.get("member") ?? scopes?.self.id;
  const defaultRange = weekRange("this");
  const range: TDayRange = {
    start: searchParams.get("start") ?? defaultRange.start,
    end: searchParams.get("end") ?? defaultRange.end,
  };

  const foundKey = workspaceSlug && member ? ["LAPORAN_PROGRES", workspaceSlug, member, range.start, range.end] : null;
  const {
    data: stored,
    error: loadError,
    isLoading,
  } = useSWR(
    foundKey,
    workspaceSlug && member ? () => laporanService.getReport(workspaceSlug, { member, ...range }) : null,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  const pollKey = workspaceSlug && stored ? ["LAPORAN_PROGRES_ID", workspaceSlug, stored.id] : null;
  const { data: polled, error: pollError } = useSWR(
    pollKey,
    workspaceSlug && stored ? () => laporanService.getById(workspaceSlug, stored.id) : null,
    {
      fallbackData: stored ?? undefined,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
      refreshInterval: (latest) => (isWorking(latest) ? POLL_MS : 0),
    }
  );

  if (!workspaceSlug) return <></>;

  const report: TProgressReport | null | undefined = polled ?? stored;
  const isConfigured = Boolean(config?.has_llm_configured) && !isLlmRefused;
  const view = deriveView({
    report,
    isLoading: isLoading || (!member && !loadError),
    hasError: Boolean(loadError ?? pollError),
    isConfigured,
  });

  const open = (next: Record<string, string>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) params.set(key, value);
    setSearchParams(params);
  };

  const generate = async () => {
    if (!member) return;
    setIsGenerating(true);
    try {
      const created = await laporanService.create(workspaceSlug, { member, ...range });
      await Promise.all([
        mutate(foundKey, created, { revalidate: false }),
        mutate(["LAPORAN_PROGRES_ID", workspaceSlug, created.id], created, { revalidate: false }),
      ]);
    } catch (e) {
      const failure = e as TProgressReportError;
      if (failure.code === "llm_not_configured") setIsLlmRefused(true);
      else
        setToast({
          type: TOAST_TYPE.ERROR,
          title: t("laporan_progres.generate_failed"),
          message: failure.error,
        });
    } finally {
      setIsGenerating(false);
    }
  };

  const exportXlsx = async (id: string) => {
    setIsExporting(true);
    try {
      const { file, fileName } = await laporanService.downloadXlsx(workspaceSlug, id);
      saveFile(file, fileName);
    } catch (e) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: t("laporan_progres.export_failed"),
        message: (e as TProgressReportError).error,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const generateButton = (label: string, variant: "primary" | "secondary" = "primary") =>
    isConfigured && (
      <Button variant={variant} size="base" onClick={() => void generate()} loading={isGenerating}>
        {label}
      </Button>
    );

  let body: ReactNode;
  switch (view.kind) {
    case "loading":
      body = (
        <Loader className="flex flex-col gap-4">
          <span className="sr-only">{t("common.loading")}</span>
          <Loader.Item height="120px" />
          <Loader.Item height="240px" />
        </Loader>
      );
      break;
    case "load_failed":
      body = (
        <Notice title={t("laporan_progres.load_failed")} role="alert">
          <Button variant="secondary" size="base" onClick={() => window.location.reload()}>
            {t("common.retry")}
          </Button>
        </Notice>
      );
      break;
    case "not_configured":
      body = (
        <Notice title={t("laporan_progres.not_configured_title")}>
          <p className="max-w-prose text-13 text-tertiary">{t("laporan_progres.not_configured_body")}</p>
        </Notice>
      );
      break;
    case "empty":
      body = (
        <Notice title={t("laporan_progres.empty_title")}>
          <p className="max-w-prose text-13 text-tertiary">{t("laporan_progres.empty_body")}</p>
          {generateButton(t("laporan_progres.generate"))}
        </Notice>
      );
      break;
    case "working":
      body = (
        <Notice title={t("laporan_progres.working_title")} isLive>
          <p className="max-w-prose text-13 text-tertiary">{t("laporan_progres.working_body")}</p>
          <Loader className="w-48">
            <Loader.Item height="6px" />
          </Loader>
        </Notice>
      );
      break;
    case "failed":
      body = (
        <Notice title={t("laporan_progres.failed_title")} role="alert">
          <p className="max-w-prose text-13 text-tertiary">{view.error || t("laporan_progres.failed_fallback")}</p>
          {generateButton(t("common.retry"), "secondary")}
        </Notice>
      );
      break;
    case "completed": {
      const done = view.report;
      body = (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-12 text-tertiary">
              <p className="text-13 [overflow-wrap:anywhere] text-secondary">
                {t("laporan_progres.meta", {
                  name: done.member.display_name,
                  start: formatDay(done.start, currentLocale),
                  end: formatDay(done.end, currentLocale, true),
                  count: done.item_count,
                })}
              </p>
              {done.model && done.generated_at && (
                <p>
                  {t("laporan_progres.meta_generated", {
                    model: done.model,
                    time: new Date(done.generated_at).toLocaleString(currentLocale),
                  })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {generateButton(t("laporan_progres.regenerate"), "secondary")}
              <Button size="base" onClick={() => void exportXlsx(done.id)} loading={isExporting}>
                {t("laporan_progres.export_xlsx")}
              </Button>
            </div>
          </div>
          {done.groups.length === 0 ? (
            <p className="text-13 text-tertiary">{t("laporan_progres.no_items")}</p>
          ) : (
            <>
              <Section id="laporan-ringkasan" title={t("laporan_progres.summary_title")}>
                <SummaryTable groups={done.groups} />
              </Section>
              <Section id="laporan-tugas" title={t("laporan_progres.items_title")}>
                <WorkItemsTable workspaceSlug={workspaceSlug} groups={done.groups} />
              </Section>
            </>
          )}
        </div>
      );
      break;
    }
  }

  return (
    <>
      <PageHead title={t("laporan_progres.title")} />
      <PageShell width="wide">
        <PageShell.Header
          title={t("laporan_progres.title")}
          description={<p>{t("laporan_progres.description")}</p>}
          actions={
            <>
              <MemberPicker
                options={scopes}
                value={member ?? ""}
                onChange={(id) => open({ member: id, start: range.start, end: range.end })}
              />
              <RangePicker range={range} onChange={(next) => open({ ...(member ? { member } : {}), ...next })} />
            </>
          }
        />
        {body}
      </PageShell>
    </>
  );
}

function Notice({
  title,
  role,
  isLive,
  children,
}: {
  title: string;
  role?: "alert";
  isLive?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      aria-live={isLive ? "polite" : undefined}
      className="flex flex-col items-start gap-3 rounded-card border border-subtle bg-layer-1 px-5 py-6"
    >
      <h2 className="text-14 font-semibold text-primary">{title}</h2>
      {children}
    </div>
  );
}

export default observer(LaporanProgresPage);
