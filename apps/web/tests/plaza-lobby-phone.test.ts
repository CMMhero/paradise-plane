/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: telepon meja di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bagian murni adaptor telepon meja (lobby-phone-map.ts): status panggilan
 * Obrolan ke status lobby dan daftar kontak.
 */

import { describe, expect, it } from "vite-plus/test";
import type { IWorkspaceMember } from "@plane/types";
import { keadaanSama, keadaanTeleponLobby, kontakTeleponLobby } from "@/components/plaza/lobby-phone-map";

const nama = (id: string) => (id === "b" ? "Budi" : null);

const anggota = (id: string, extra: Partial<IWorkspaceMember["member"]> = {}, aktif = true): IWorkspaceMember =>
  ({
    id: `wm-${id}`,
    role: 15,
    is_active: aktif,
    member: {
      id,
      display_name: id,
      first_name: "",
      last_name: "",
      avatar_url: "",
      is_bot: false,
      ...extra,
    },
  }) as IWorkspaceMember;

describe("keadaanTeleponLobby", () => {
  it("memetakan tiap status dan nama lawan", () => {
    expect(keadaanTeleponLobby({ status: "diam", lawan: "b", konferensi: null, pakaiVideo: true }, nama)).toEqual({
      status: "idle",
      with: null,
      name: null,
      video: false,
    });
    expect(keadaanTeleponLobby({ status: "berdering", lawan: "b", konferensi: null, pakaiVideo: true }, nama)).toEqual({
      status: "ringing",
      with: "b",
      name: "Budi",
      video: true,
    });
    expect(
      keadaanTeleponLobby({ status: "memanggil", lawan: "x", konferensi: null, pakaiVideo: false }, nama).status
    ).toBe("calling");
    expect(
      keadaanTeleponLobby({ status: "menyambungkan", lawan: "b", konferensi: null, pakaiVideo: false }, nama).status
    ).toBe("connecting");
  });

  it("konferensi kanal memakai nama kanal tanpa lawan", () => {
    expect(
      keadaanTeleponLobby(
        { status: "tersambung", lawan: null, konferensi: { nama: "Gudang" }, pakaiVideo: false },
        nama
      )
    ).toEqual({ status: "connected", with: null, name: "Gudang", video: false });
  });

  it("keadaanSama membandingkan isi", () => {
    const a = { status: "calling", with: "b", name: "Budi", video: false } as const;
    expect(keadaanSama(a, { ...a })).toBe(true);
    expect(keadaanSama(a, { ...a, video: true })).toBe(false);
  });
});

describe("kontakTeleponLobby", () => {
  it("menyaring diri sendiri, bot, akun terhapus dan nonaktif", () => {
    const daftar = kontakTeleponLobby(
      [
        anggota("saya"),
        anggota("bot", { is_bot: true }),
        anggota("hapus", { is_deleted: true }),
        anggota("pergi", {}, false),
        anggota("budi", { first_name: "Budi", last_name: "Santoso", avatar_url: "/a.png" }),
        undefined,
      ],
      "saya",
      (url) => `https://space.test${url}`
    );
    expect(daftar).toEqual([{ id: "budi", name: "budi", avatar: "https://space.test/a.png", detail: "Budi Santoso" }]);
  });
});
