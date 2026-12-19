/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: DM dari lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  adaPendengarDm,
  dengarDmMasuk,
  dmBaru,
  jejakDm,
  siarkanDmMasuk,
  type TDmMasuk,
} from "@/components/chat/dm-masuk";
import type { TPercakapan } from "@/services/chat.service";

const baris = (id: string, lawan: string | null, pada: string, belum: number, dariSaya = false): TPercakapan => ({
  id,
  tipe: lawan ? "dm" : "kanal",
  nama: lawan ? null : "umum",
  topik: "",
  lawan_bicara: lawan,
  pesan_terakhir_pada: pada,
  belum_dibaca: belum,
  ikut: true,
  isi: `isi ${id} ${pada}`,
  dari_saya: dariSaya,
  created_at: pada,
});

describe("dmBaru", () => {
  const awal = [baris("r1", "budi", "10:00", 0), baris("r2", "citra", "09:00", 1), baris("k1", null, "08:00", 0)];

  it("first load announces nothing, even with unread conversations", () => {
    expect(dmBaru(null, awal, "aku")).toEqual([]);
  });

  it("announces a DM whose last message changed and is unread, not channels or my own sends", () => {
    const sesudah = [
      baris("r1", "budi", "10:05", 1),
      baris("r2", "citra", "09:00", 1),
      baris("k1", null, "10:06", 3),
      baris("r3", "dewi", "10:07", 1, true),
      baris("r4", "eka", "10:08", 2),
    ];
    expect(dmBaru(jejakDm(awal), sesudah, "aku").map((dm) => [dm.dari, dm.pada])).toEqual([
      ["budi", "10:05"],
      ["eka", "10:08"],
    ]);
  });

  it("a message already read elsewhere (count back to zero) is not announced", () => {
    expect(dmBaru(jejakDm(awal), [baris("r1", "budi", "10:05", 0)], "aku")).toEqual([]);
  });

  it("notes to myself are never announced", () => {
    expect(dmBaru(new Map(), [baris("r9", "aku", "11:00", 1)], "aku")).toEqual([]);
  });
});

describe("siarkanDmMasuk", () => {
  it("reaches each listener once per message, however many surfaces detect it", () => {
    const diterima: TDmMasuk[] = [];
    expect(adaPendengarDm()).toBe(false);
    const lepas = dengarDmMasuk((dm) => diterima.push(dm));
    expect(adaPendengarDm()).toBe(true);
    const dm = { dari: "budi", ruang: "r1", isi: "hai", pada: "10:05" };
    siarkanDmMasuk(dm);
    siarkanDmMasuk({ ...dm });
    siarkanDmMasuk({ ...dm, pada: "10:06" });
    expect(diterima.map((d) => d.pada)).toEqual(["10:05", "10:06"]);
    lepas();
    expect(adaPendengarDm()).toBe(false);
  });
});
