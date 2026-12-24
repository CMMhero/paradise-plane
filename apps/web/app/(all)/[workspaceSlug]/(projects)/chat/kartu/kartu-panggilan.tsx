/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu log panggilan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Phone, Video } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Badge } from "@plane/propel/badge";
import type { TBadgeVariant } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { AksiKartu, BarisStatus, KartuObrolan } from "./bagian";
import type { TKartuPesanProps } from "./kartu-pesan";
import { bacaLogPanggilan, formatDurasi } from "./muatan";
import type { TLogPanggilan } from "./muatan";

const rupaStatus = (log: TLogPanggilan, sayaMenelepon: boolean): { varian: TBadgeVariant; kunci: string } => {
  if (log.status === "berlangsung") return { varian: "success", kunci: "chatkartu_ui.call_ongoing" };
  if (log.status === "selesai") return { varian: "neutral", kunci: "chatkartu_ui.call_ended" };
  // Yang menelepon membaca "No answer"; yang ditelepon membaca "Missed".
  return { varian: "danger", kunci: sayaMenelepon ? "chat_ui.call_ring.no_answer_title" : "chatkartu_ui.call_missed" };
};

export function KartuPanggilan({ pesan, namaOrang, nada, sayaId, jejak, onTelepon, onGabung }: TKartuPesanProps) {
  const { t } = useTranslation();
  const log = bacaLogPanggilan(pesan.muatan);
  const sayaMenelepon = !!sayaId && log.oleh === sayaId;
  const { varian, kunci } = rupaStatus(log, sayaMenelepon);
  const oleh = t("chatkartu_ui.started_by", { name: log.oleh ? namaOrang(log.oleh) : t("chatkartu_ui.someone") });
  const selesai =
    log.status === "selesai"
      ? [t(kunci), log.durasi === null ? "" : formatDurasi(log.durasi)].filter(Boolean).join(" · ")
      : "";
  const gabung = log.status === "berlangsung" ? onGabung : undefined;
  const telepon = log.status === "berlangsung" ? undefined : onTelepon;
  const ikon = log.video ? <Video /> : <Phone />;

  return (
    <KartuObrolan
      nada={nada}
      jenis={log.konferensi ? "konferensi" : log.video ? "video" : "suara"}
      keadaan={log.status === "tak_terjawab" ? "terlewat" : undefined}
      aria={oleh}
      jejak={jejak}
    >
      <BarisStatus keterangan={selesai || undefined}>
        <span className="text-13 text-primary">{oleh}</span>
        {log.status === "selesai" ? null : <Badge variant={varian}>{t(kunci)}</Badge>}
      </BarisStatus>
      <AksiKartu>
        {gabung ? (
          <span className="kartu-chat__utama contents">
            <Button variant="primary" size="base" prependIcon={ikon} onClick={() => gabung(log.video)}>
              {t("chat_ui.join")}
            </Button>
          </span>
        ) : null}
        {telepon ? (
          <Button variant="secondary" size="base" prependIcon={ikon} onClick={() => telepon(log.video)}>
            {t(sayaMenelepon || log.konferensi ? "chatkartu_ui.call_again" : "chatkartu_ui.call_back")}
          </Button>
        ) : null}
      </AksiKartu>
    </KartuObrolan>
  );
}
