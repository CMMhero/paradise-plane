/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  hrefAman,
  labelTipeBerkas,
  namaLampiranDariNilai,
  ringkasPerubahanTeks,
  teksDariHtml,
  ukuranBerkas,
} from "@/lib/riwayat-rinci";

describe("teksDariHtml", () => {
  it("drops tags, keeps words apart across blocks, decodes common entities", () => {
    expect(teksDariHtml("<p>Halo&nbsp;semua</p><p>Rapat &amp; makan</p>")).toBe("Halo semua Rapat & makan");
  });

  it("names mentions and images instead of dropping them", () => {
    expect(
      teksDariHtml('<p>cc <mention-component entity_identifier="x" entity_name="user_mention"></mention-component></p>')
    ).toBe("cc @user_mention");
    expect(teksDariHtml('<p>lihat</p><image-component src="a"></image-component>')).toBe("lihat [image]");
  });

  it("returns an empty string for empty input", () => {
    expect(teksDariHtml(null)).toBe("");
    expect(teksDariHtml("<p></p>")).toBe("");
  });
});

describe("ringkasPerubahanTeks", () => {
  it("reports only the changed words, not the shared start and end", () => {
    expect(ringkasPerubahanTeks("Kirim laporan ke Budi hari Senin", "Kirim laporan ke Sari hari Senin")).toEqual({
      jenis: "diubah",
      dihapus: "Budi",
      ditambah: "Sari",
    });
  });

  it("never cuts a word in half", () => {
    const hasil = ringkasPerubahanTeks("biaya transport", "biaya transportasi");
    expect(hasil).toEqual({ jenis: "diubah", dihapus: "transport", ditambah: "transportasi" });
  });

  it("tells a first description and a cleared one apart from an edit", () => {
    expect(ringkasPerubahanTeks("", "Baru")).toEqual({ jenis: "diisi", ditambah: "Baru" });
    expect(ringkasPerubahanTeks("Lama", "")).toEqual({ jenis: "dikosongkan", dihapus: "Lama" });
    expect(ringkasPerubahanTeks("Sama", "Sama")).toEqual({ jenis: "sama" });
  });

  it("shows a pure insertion as an addition with nothing removed", () => {
    expect(ringkasPerubahanTeks("Rapat jam 9", "Rapat penting jam 9")).toEqual({
      jenis: "diubah",
      dihapus: "",
      ditambah: "penting",
    });
  });

  it("trims long changes with an ellipsis", () => {
    const panjang = "kata ".repeat(100).trim();
    const hasil = ringkasPerubahanTeks("", panjang, 20);
    expect(hasil.jenis).toBe("diisi");
    if (hasil.jenis === "diisi") {
      expect(hasil.ditambah.endsWith("…")).toBe(true);
      expect(hasil.ditambah.length).toBeLessThanOrEqual(21);
    }
  });
});

describe("namaLampiranDariNilai", () => {
  it("keeps a plain file name as it is (rows recorded after this change)", () => {
    expect(namaLampiranDariNilai("laporan Q4.pdf")).toBe("laporan Q4.pdf");
  });

  it("recovers the name from an old storage key or URL", () => {
    expect(
      namaLampiranDariNilai("2b9a1c3e-0000-4000-8000-000000000000/0123456789abcdef0123456789abcdef-laporan.pdf")
    ).toBe("laporan.pdf");
    expect(
      namaLampiranDariNilai(
        "https://s3.example/uploads/ws/0123456789abcdef0123456789abcdef-foto%20rapat.jpg?X-Amz-Signature=abc"
      )
    ).toBe("foto rapat.jpg");
  });

  it("returns an empty string when there is nothing to name", () => {
    expect(namaLampiranDariNilai(undefined)).toBe("");
    expect(namaLampiranDariNilai("")).toBe("");
  });
});

describe("labelTipeBerkas and ukuranBerkas", () => {
  it("prefers the extension, falls back to the MIME subtype", () => {
    expect(labelTipeBerkas("laporan.pdf", "application/pdf")).toBe("PDF");
    expect(labelTipeBerkas("tanpa-ekstensi", "image/png")).toBe("PNG");
    expect(labelTipeBerkas("tanpa-ekstensi", "")).toBe("");
  });

  it("formats sizes and ignores missing ones", () => {
    expect(ukuranBerkas(512)).toBe("512 B");
    expect(ukuranBerkas(2048)).toBe("2 KB");
    expect(ukuranBerkas(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(ukuranBerkas(2 * 1024 * 1024)).toBe("2 MB");
    expect(ukuranBerkas(null)).toBe("");
    expect(ukuranBerkas(undefined)).toBe("");
  });
});

describe("hrefAman", () => {
  it("allows web and mail links only", () => {
    expect(hrefAman("https://contoh.test/a")).toBe("https://contoh.test/a");
    expect(hrefAman("mailto:a@b.test")).toBe("mailto:a@b.test");
    expect(hrefAman("javascript:alert(1)")).toBeUndefined();
    expect(hrefAman(" JavaScript:alert(1)")).toBeUndefined();
    expect(hrefAman(undefined)).toBeUndefined();
  });
});

describe("teksDariHtml leaves no tag behind", () => {
  it("strips nested and decoded tags", () => {
    for (const input of ["<scr<b>ipt>alert(1)", "&lt;script&gt;alert(1)", "<<b>script>x", "<script"]) {
      expect(teksDariHtml(input).toLowerCase()).not.toContain("<script");
    }
    expect(teksDariHtml("<p>halo <b>dunia</b></p>")).toBe("halo dunia");
  });
});
