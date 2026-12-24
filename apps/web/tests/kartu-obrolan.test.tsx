/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu obrolan, satu susunan untuk semua jenis
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { TPesan } from "@/services/chat.service";

vi.mock("mobx-react", () => ({ observer: <T,>(c: T) => c }));
vi.mock("@plane/i18n", () => ({
  useTranslation: () => ({
    t: (kunci: string, isi?: Record<string, unknown>) =>
      isi ? `${kunci}(${Object.values(isi).filter(Boolean).join(",")})` : kunci,
  }),
}));
vi.mock("@/hooks/store/use-member", () => ({
  useMember: () => ({
    workspace: { getWorkspaceMemberDetails: (id: string) => ({ member: { id, display_name: id } }) },
  }),
}));
vi.mock("@/hooks/use-platform-os", () => ({ usePlatformOS: () => ({ isMobile: false }) }));
vi.mock("@/hooks/editor/rujukan-label-cache", () => ({ getRujukanLabel: () => undefined }));
vi.mock("@/services/persetujuan.service", () => ({ PersetujuanService: class {} }));
vi.mock("@/components/plaza/plaza-cosmetics", () => ({
  PlazaAvatarBorder: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import { KartuPesan, adalahKartu } from "@/app/(all)/[workspaceSlug]/(projects)/chat/kartu/kartu-pesan";
import type { TKartuPesanProps } from "@/app/(all)/[workspaceSlug]/(projects)/chat/kartu/kartu-pesan";

const pesan = (jenis: string, muatan: Record<string, unknown> = {}): TPesan => ({
  id: "p1",
  pengirim: "ani",
  isi: "isi cadangan",
  jenis: jenis as TPesan["jenis"],
  muatan,
  created_at: "2026-12-24T09:00:00.000Z",
  lampiran: [],
  disunting: false,
  sudah_dibaca: false,
  balasan_ke: null,
  reaksi: [],
  baru: false,
});

const kerja = (detail: Record<string, unknown> = {}, persetujuan?: Record<string, unknown>) => ({
  aktor: "ani",
  penerima: "budi",
  workspace_slug: "ws",
  project: { id: "pr1", nama: "Sales", identifier: "SAL" },
  tugas: { id: "t1", nomor: "SAL-7", judul: "Send the quote", state: "Todo", state_group: "unstarted", assignees: [] },
  detail,
  persetujuan,
});
const minta = (status: string) => kerja({ verb: "submitted" }, { id: "a1", project_id: "pr1", status });
const telepon = (status: string, isi: Record<string, unknown> = {}) => ({ status, oleh: "ani", durasi: null, ...isi });

const gambar = (p: TPesan, props: Partial<TKartuPesanProps> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <KartuPesan
        pesan={p}
        namaOrang={(id) => id}
        nada="netral"
        dariSaya={false}
        sayaId="budi"
        jejak={<time>09:00</time>}
        {...props}
      />
    </MemoryRouter>
  );

/** [nama, pesan, jenis di selongsongnya]. Setiap jenis dan keadaan yang dikirim server. */
const SEMUA: [string, TPesan, string][] = [
  ["approval waiting", pesan("persetujuan", minta("menunggu")), "persetujuan"],
  ["approval approved", pesan("persetujuan", minta("disetujui")), "persetujuan"],
  ["approval rejected", pesan("persetujuan", minta("ditolak")), "persetujuan"],
  ["result approved", pesan("persetujuan", kerja({ verb: "approved" })), "persetujuan"],
  ["result rejected", pesan("persetujuan", kerja({ verb: "rejected" }, { id: "a1", alasan: "Wrong" })), "persetujuan"],
  ["assignment", pesan("tugas", kerja({ deskripsi: "Before noon" })), "tugas"],
  ["mention", pesan("mention", kerja({ komentar: "@budi look" })), "mention"],
  ["comment", pesan("komentar", kerja({ komentar: "Done" })), "komentar"],
  ["update", pesan("pembaruan", kerja({ field: "state", lama: "Todo", baru: "Done" })), "pembaruan"],
  ["undone update", pesan("pembaruan", kerja({ batal: true })), "pembaruan"],
  ["department", pesan("project", { ...kerja(), tugas: null }), "project"],
  ["department, empty payload", pesan("project"), "project"],
  ["voice call, live", pesan("panggilan", telepon("berlangsung")), "suara"],
  ["video call, ended", pesan("panggilan", telepon("selesai", { video: true, durasi: 75 })), "video"],
  ["voice call, missed", pesan("panggilan", telepon("tak_terjawab")), "suara"],
  ["group call, live", pesan("panggilan", telepon("berlangsung", { konferensi: true })), "konferensi"],
  ["release", pesan("changelog", { versi: "2.3.0", entri: [{ type: "Added", text: "Cards" }] }), "changelog"],
  ["release, empty payload", pesan("changelog"), "changelog"],
  ["unknown future type", pesan("jajak_pendapat", { apa: ["saja"] }), "sistem"],
];

describe("chat cards", () => {
  it.each(SEMUA)("%s goes through the one shell, once", (_nama, p, jenis) => {
    expect(adalahKartu(p)).toBe(true);
    for (const nada of ["netral", "aksen", "plaza"] as const) {
      const html = gambar(p, { nada });
      expect(html.match(/<section/g)).toHaveLength(1);
      expect(html).toContain(`data-jenis-kartu="${jenis}"`);
      expect(html).toContain(`data-nada="${nada}"`);
      // Kepala: jam selalu di kartunya, dan lebarnya satu untuk semua jenis.
      expect(html).toContain("<time>09:00</time></span></header>");
      expect(html).toContain("w-96 max-w-full");
    }
  });

  it("a type or payload it cannot read falls back to the message text", () => {
    expect(gambar(pesan("jajak_pendapat", { apa: 1 }))).toContain("isi cadangan");
    expect(gambar(pesan("tugas"))).toContain("isi cadangan");
    expect(gambar(pesan("panggilan"))).toContain("chatkartu_ui.call_ongoing");
    expect(adalahKartu(pesan("teks"))).toBe(false);
  });

  it("offers a decision only to the approver, and only while it waits", () => {
    const tombol = (p: TPesan, props?: Partial<TKartuPesanProps>) =>
      gambar(p, props).includes(">chatkartu_ui.approve</button>");
    expect(tombol(pesan("persetujuan", minta("menunggu")))).toBe(true);
    // Milik saya, juga di gelembung Plaza saya sendiri.
    expect(tombol(pesan("persetujuan", minta("menunggu")), { dariSaya: true, nada: "plaza" })).toBe(false);
    expect(tombol(pesan("persetujuan", minta("disetujui")))).toBe(false);
    expect(
      tombol(pesan("persetujuan", minta("menunggu")), {
        pemutus: { status: "ditolak", oleh: "citra", pada: "2026-12-24T10:00:00.000Z" },
      })
    ).toBe(false);
  });

  it("says who decided when the conversation knows, and gives the reason", () => {
    const html = gambar(pesan("persetujuan", minta("menunggu")), {
      pemutus: { status: "disetujui", oleh: "citra", pada: "2026-12-24T10:00:00.000Z" },
    });
    expect(html).toContain("issue.approval.badge.approved");
    expect(html).toContain("citra · ");
    const ditolak = gambar(pesan("persetujuan", kerja({ verb: "rejected" }, { id: "a1", alasan: "Wrong weight" })));
    expect(ditolak).toContain("issue.approval.badge.rejected");
    expect(ditolak).toMatch(/<blockquote[^>]*>Wrong weight</);
  });

  it("shows an update as before and after, also for a single field", () => {
    const html = gambar(pesan("pembaruan", kerja({ field: "state", lama: "Todo", baru: "Done" })));
    expect(html).toMatch(/>state<.*>Todo<.*chatkartu_ui.changed_to.*>Done</);
    const label = gambar(
      pesan("pembaruan", kerja({ perubahan: [{ field: "labels", tambah: ["Bug"], hapus: ["Old"] }] }))
    );
    expect(label).toContain("+Bug -Old");
  });

  it("offers join on a live call only when there is one to join, call again when it is over", () => {
    const aksi = { onTelepon: () => undefined, onGabung: () => undefined };
    const hidup = pesan("panggilan", telepon("berlangsung", { konferensi: true }));
    expect(gambar(hidup, aksi)).toContain("chat_ui.join");
    expect(gambar(hidup, { onTelepon: aksi.onTelepon })).not.toContain("<button");
    const lewat = pesan("panggilan", telepon("tak_terjawab"));
    expect(gambar(lewat, aksi)).toContain("chatkartu_ui.call_back");
    expect(gambar(lewat, aksi)).toContain("chatkartu_ui.call_missed");
    const saya = gambar(lewat, { ...aksi, sayaId: "ani", dariSaya: true });
    expect(saya).toContain("chatkartu_ui.call_again");
    expect(saya).toContain("chat_ui.call_ring.no_answer_title");
  });
});
