/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: pemeriksaan kartu kerja beruntun
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Jalankan dari root repo:
 *
 *   pnpm dlx tsx "apps/web/app/(all)/[workspaceSlug]/(projects)/chat/rentetan/rentetan.check.ts"
 */

import assert from "node:assert/strict";
import type { TPesan } from "@/services/chat.service";
import { susunBaris } from "../baris";
import { buatKunciRentetan, rentetanBerisi, ringkasRentetan, satukanRentetan } from "./rentetan";
import type { TBarisRentetan, TBarisTampil } from "./rentetan";

const ANI = "ani";
const BUDI = "budi";
const SEKARANG = new Date("2026-12-24T15:00:00");

type TOpsi = Partial<TPesan> & { verb?: string; id_persetujuan?: string };
/** Satu pesan `menit` sesudah pukul 09.00. */
const p = (id: string, pengirim: string, menit: number, jenis: TPesan["jenis"], opsi: TOpsi = {}): TPesan => {
  const { verb, id_persetujuan, ...sisa } = opsi;
  return {
    id,
    pengirim,
    isi: id,
    jenis,
    muatan: { detail: { verb }, persetujuan: id_persetujuan ? { id: id_persetujuan } : undefined },
    created_at: new Date(new Date("2026-12-24T09:00:00").getTime() + menit * 60000).toISOString(),
    lampiran: [],
    disunting: false,
    sudah_dibaca: false,
    balasan_ke: null,
    reaksi: [],
    baru: false,
    ...sisa,
  };
};
const minta = (i: number, menit = i * 0.5, opsi: TOpsi = {}) =>
  p(`m${i}`, ANI, menit, "persetujuan", { verb: "submitted", id_persetujuan: `a${i}`, ...opsi });
const putus = (i: number, menit: number, verb = "approved") =>
  p(`h${i}`, BUDI, menit, "persetujuan", { verb, id_persetujuan: `a${i}` });
const teks = (id: string, pengirim: string, menit: number, opsi: TOpsi = {}) => p(id, pengirim, menit, "teks", opsi);
const jam = (t: string): TOpsi => ({ created_at: new Date(t).toISOString() });
const urutan = (n: number) => Array.from({ length: n }, (_, i) => i);

const susun = (pesan: TPesan[], kunci?: ReturnType<typeof buatKunciRentetan>) =>
  satukanRentetan(susunBaris(pesan, BUDI, SEKARANG), kunci);
const blok = (b: TBarisTampil[]) => b.filter((x): x is TBarisRentetan => x.jenis === "rentetan");
/** Bentuk ringkas satu susunan: "minta:12", id pesan biasa, atau nama garisnya. */
const bentuk = (b: TBarisTampil[]) =>
  b.map((x) =>
    x.jenis === "rentetan" ? `${x.golongan}:${x.pesan.length}` : x.jenis === "pesan" ? x.pesan.id : x.jenis
  );

// Satu kartu tetap kartu biasa; dua ke atas jadi satu blok, juga 60.
{
  assert.deepEqual(bentuk(susun([minta(0)])), ["tanggal", "m0"]);
  for (const n of [2, 12, 60])
    assert.deepEqual(bentuk(susun(urutan(n).map((i) => minta(i)))), ["tanggal", `minta:${n}`]);
}

// Pesan biasa memutus; batu nisan tidak.
{
  assert.deepEqual(bentuk(susun([minta(0), minta(1), teks("hai", ANI, 2), minta(5), minta(6)])), [
    "tanggal",
    "minta:2",
    "hai",
    "minta:2",
  ]);
  assert.deepEqual(bentuk(susun([minta(0), teks("x", ANI, 0.2, { dihapus: true }), minta(1)])), [
    "tanggal",
    "minta:2",
    "x",
  ]);
}

// Jeda diukur dari kartu SEBELUMNYA, bukan dari yang pertama.
{
  assert.deepEqual(bentuk(susun([minta(0, 0), minta(1, 9), minta(2, 18)])), ["tanggal", "minta:3"]);
  assert.deepEqual(bentuk(susun([minta(0, 0), minta(1, 11)])), ["tanggal", "m0", "m1"]);
}

// Ganti hari memutus: tanggalnya tetap benar untuk tiap blok.
{
  const b = susun([
    minta(0, 0, jam("2026-12-23T23:57:00")),
    minta(1, 0, jam("2026-12-23T23:58:00")),
    minta(2, 0, jam("2026-12-24T00:01:00")),
    minta(3, 0, jam("2026-12-24T00:02:00")),
  ]);
  assert.deepEqual(bentuk(b), ["tanggal", "minta:2", "tanggal", "minta:2"]);
}

// Permintaan dan kartu "updated" yang berselang-seling: dua blok yang tidak saling melompat.
{
  const pesan = urutan(4).flatMap((i) => [minta(i), p(`u${i}`, ANI, i * 0.5 + 0.1, "pembaruan")]);
  assert.deepEqual(bentuk(susun(pesan)), ["tanggal", "minta:4", "kabar:4"]);
  assert.deepEqual(bentuk(susun(pesan.slice(0, 7))), ["tanggal", "minta:4", "kabar:3"]);
}

// Hasil dari penyetuju: satu blok, ringkas karena permintaannya bersebelahan.
{
  const b = susun([
    ...urutan(12).map((i) => minta(i)),
    ...urutan(11).map((i) => putus(i, 20 + i * 0.1, i < 9 ? "approved" : "rejected")),
  ]);
  assert.deepEqual(bentuk(b), ["tanggal", "minta:12", "hasil:11"]);
  const [permintaan, hasil] = blok(b);
  assert.equal(permintaan.dariSaya, false);
  assert.equal(hasil.dariSaya, true);
  assert.equal(hasil.ringkas, true);
  assert.equal(permintaan.putusan.get("a0")?.status, "disetujui");
  assert.equal(permintaan.putusan.get("a9")?.status, "ditolak");
  assert.equal(permintaan.putusan.get("a11"), undefined);
  assert.deepEqual(ringkasRentetan("hasil", hasil.pesan), { golongan: "hasil", jumlah: 11, disetujui: 9, ditolak: 2 });
}

// Permintaan tunggal membawa siapa yang memutuskan dan kapan, dari kartu hasilnya.
{
  const b = susun([minta(0), teks("ok", BUDI, 2), putus(0, 3, "rejected")]);
  const satu = b.find((x) => x.jenis === "pesan" && x.pesan.id === "m0");
  assert.deepEqual(satu?.jenis === "pesan" ? satu.pemutus : null, {
    status: "ditolak",
    oleh: BUDI,
    pada: putus(0, 3).created_at,
  });
}

// Hasil tanpa permintaan yang tampak (sudah lama, atau ada obrolan di antaranya) dijabarkan penuh.
{
  assert.equal(blok(susun([putus(0, 1), putus(1, 2)]))[0].ringkas, false);
  const b = susun([minta(0), minta(1), teks("ok", BUDI, 2), putus(0, 3), putus(1, 4)]);
  assert.equal(blok(b)[1].ringkas, false);
}

// Diputuskan sambil permintaan terus masuk: blok yang bertambah turun ke bawah.
{
  const pesan = [minta(0), minta(1), putus(0, 2), putus(1, 3), minta(4, 4)];
  assert.deepEqual(bentuk(susun(pesan)), ["tanggal", "hasil:2", "minta:3"]);
}

// Garis "belum dibaca" di tengah rentetan naik ke atas bloknya, bukan membelahnya.
{
  const pesan = urutan(6).map((i) => minta(i, i * 0.5, { baru: i >= 3 }));
  assert.deepEqual(bentuk(susun([teks("hai", ANI, -1), ...pesan])), ["tanggal", "hai", "belum-dibaca", "minta:6"]);
}

// Batas halaman: riwayat lama menyambung ke blok yang sama, kuncinya tidak berganti.
{
  const kunci = buatKunciRentetan();
  const semua = urutan(20).map((i) => minta(i));
  const [awal] = blok(susun(semua.slice(8), kunci));
  const [sesudahLama] = blok(susun(semua, kunci));
  const [sesudahBaru] = blok(susun([...semua, minta(20)], kunci));
  assert.equal(sesudahLama.pesan.length, 20);
  assert.equal(sesudahLama.kunci, awal.kunci);
  assert.equal(sesudahBaru.kunci, awal.kunci);
}

// Dua orang di satu kanal tidak pernah tercampur.
{
  const b = susun([
    minta(0),
    p("c0", "citra", 0.1, "persetujuan", { verb: "submitted" }),
    minta(1),
    p("c1", "citra", 0.6, "persetujuan", { verb: "submitted" }),
  ]);
  assert.deepEqual(
    blok(b).map((x) => new Set(x.pesan.map((y) => y.pengirim)).size),
    [1, 1]
  );
}

// Gelembung sesudah blok membuka kelompoknya sendiri (avatar dan jarak atas).
{
  const b = susun([minta(0), minta(1), teks("ok", ANI, 1)]);
  const akhir = b[b.length - 1];
  assert.equal(akhir.jenis === "pesan" && akhir.awalKelompok, true);
}

// Lompatan menemukan blok yang memuat pesannya.
{
  const b = susun(urutan(12).map((i) => minta(i)));
  assert.equal(rentetanBerisi(b, "m11"), blok(b)[0]);
  assert.equal(rentetanBerisi(b, "tidak-ada"), undefined);
}

console.log("rentetan: semua pemeriksaan lulus");
