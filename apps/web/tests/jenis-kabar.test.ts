/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: jenis kabar, satu nama untuk semua layar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { jenisGolongan, jenisKartu, rupaNotifikasi } from "@/lib/jenis-kabar";
import { golonganKartu } from "@/lib/rentetan-kartu";

const baris = (field: string, verb = "updated", new_value = "", sebut = false) => ({
  is_mentioned_notification: sebut,
  data: { issue_activity: { field, verb, new_value } },
});

describe("one kind for the card, the inbox row and the popup", () => {
  it.each([
    ["persetujuan", "submitted", baris("approval", "submitted")],
    ["persetujuan", "approved", baris("approval", "approved")],
    ["tugas", "", baris("assignees")],
    ["mention", "", baris("comment", "created", "<p>x</p>", true)],
    ["pembaruan", "", baris("state")],
  ])("%s %s", (jenis, verb, n) => {
    const golongan = golonganKartu(jenis, verb);
    expect(rupaNotifikasi(n).jenis).toBe(jenisKartu(jenis));
    expect(golongan && jenisGolongan(golongan)).toBe(jenisKartu(jenis));
  });

  it("gives states their own look", () => {
    expect(rupaNotifikasi(baris("approval", "submitted")).keadaan).toBe("menunggu");
    expect(rupaNotifikasi(baris("approval", "rejected")).keadaan).toBe("ditolak");
    expect(rupaNotifikasi(baris("deadline", "due", "3"))).toEqual({ jenis: "tenggat", keadaan: "terlambat" });
    expect(rupaNotifikasi(baris("deadline", "due", "-1"))).toEqual({ jenis: "tenggat", keadaan: undefined });
  });

  it("a Plaza reminder is not an update of a work item", () => {
    expect(rupaNotifikasi(baris("plaza", "packs", "3"))).toEqual({ jenis: "plaza" });
  });

  it("falls back for what it does not know", () => {
    expect(jenisKartu("jajak_pendapat")).toBe("sistem");
    expect(jenisKartu(undefined)).toBe("sistem");
    expect(rupaNotifikasi({})).toEqual({ jenis: "pembaruan" });
  });
});
