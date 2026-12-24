/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: pemeriksaan kalimat dan bunyi kartu beruntun
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Jalankan dari root repo: pnpm dlx tsx apps/web/core/lib/rentetan-kartu.check.ts

import assert from "node:assert/strict";
import { ringkasPercakapan, ringkasRentetanNotifikasi } from "../components/notifikasi/teks";
import { buatPenjagaBunyi, golonganKartu, kalimatRentetan } from "./rentetan-kartu";

const t = (kunci: string, isi?: Record<string, unknown>) =>
  isi && Object.keys(isi).length > 0 ? `${kunci} ${JSON.stringify(isi)}` : kunci;
const MENIT = 60000;

assert.equal(golonganKartu("persetujuan", "submitted"), "minta");
assert.equal(golonganKartu("persetujuan", "rejected"), "hasil");
assert.equal(golonganKartu("komentar", ""), golonganKartu("pembaruan", ""));
assert.equal(golonganKartu("teks", ""), null);
assert.equal(golonganKartu("panggilan", ""), null);

const minta = (jumlah: number) => ({ golongan: "minta" as const, jumlah, disetujui: 0, ditolak: 0 });
assert.equal(kalimatRentetan(minta(1), t), null, "satu kartu memakai isinya sendiri");
assert.equal(kalimatRentetan(null, t), null);
assert.equal(kalimatRentetan(minta(12), t), 'chatkartu_ui.preview_requested {"count":12}');
assert.equal(
  kalimatRentetan({ golongan: "hasil", jumlah: 11, disetujui: 9, ditolak: 2 }, t),
  'chatkartu_ui.preview_decided {"approved":9,"rejected":2}'
);

// Dua belas permintaan, satu tiap 20 detik, masing-masing tiba lewat obrolan DAN inbox: satu bunyi.
{
  const jaga = buatPenjagaBunyi();
  const kabar = Array.from({ length: 12 }, (_, i) => i * 20000).flatMap((w) => [
    jaga("ani", "minta", "obrolan", w),
    jaga("ani", "minta", "inbox", w + 300),
  ]);
  assert.equal(kabar.filter((k) => k === "bunyi").length, 1);
  assert.equal(kabar[0], "bunyi", "yang pertama tidak ditunda");
  assert.equal(kabar.filter((k) => k === "perbarui").length, 11);
  assert.equal(jaga("budi", "minta", "obrolan", 4 * MENIT), "bunyi", "orang lain tetap berbunyi");
  assert.equal(jaga("ani", "hasil", "obrolan", 4 * MENIT), "bunyi", "golongan lain tetap berbunyi");
  assert.equal(jaga("ani", "minta", "obrolan", 8 * MENIT), "bunyi", "sesudah tenang, berbunyi lagi");
}

// Rentetan yang tidak putus-putus tidak membisukan orangnya selamanya.
{
  const jaga = buatPenjagaBunyi();
  const bunyi = Array.from({ length: 31 }, (_, i) => jaga("ani", "kabar", "obrolan", i * MENIT)).filter(
    (k) => k === "bunyi"
  );
  assert.equal(bunyi.length, 3);
}

// Pop-up percakapan dan inbox menyebut jumlahnya.
{
  const dm = { id: "r", lawan_bicara: "ani", belum_dibaca: 12, isi: "Approval: OPS-1", rentetan: minta(12) };
  const ringkas = ringkasPercakapan([dm], () => "Ani", t);
  assert.equal(ringkas?.judul, "Ani");
  assert.equal(ringkas?.isi, 'chatkartu_ui.preview_requested {"count":12}');
  assert.equal(ringkas?.golongan, "minta");
  assert.equal(ringkasPercakapan([{ ...dm, rentetan: null, isi: "halo" }], () => "Ani", t)?.golongan, null);

  const baris = {
    triggered_by_details: { display_name: "Ani" },
    data: { issue: { name: "Judul" }, issue_activity: { field: "approval", verb: "submitted" } },
  };
  assert.deepEqual(
    ringkasRentetanNotifikasi(
      Array.from({ length: 12 }, () => baris),
      t
    ),
    {
      judul: "Ani",
      isi: 'chatkartu_ui.batch_requested {"count":12,"name":"Ani"}',
    }
  );
  assert.equal(ringkasRentetanNotifikasi([baris], t).isi, 'chatkartu_ui.approval_submitted {"name":"Ani"}');
}

console.log("rentetan-kartu: semua pemeriksaan lulus");
