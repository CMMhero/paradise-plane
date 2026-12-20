/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Pemeriksaan pilihAnggotaHadir. Jalankan DARI packages/i18n:
 *
 *   cd packages/i18n
 *   pnpm exec tsx "../../apps/web/app/(all)/[workspaceSlug]/(projects)/chat/anggota-hadir.check.ts"
 */

import assert from "node:assert/strict";
import { pilihAnggotaHadir } from "./anggota-hadir";

const nama = (id: string) => ({ a: "Ani", b: "Budi", c: "Citra", d: "Dedi", me: "Saya" })[id] ?? id;
const peta = new Map<string, "online" | "away">([
  ["a", "away"],
  ["b", "online"],
  ["c", "online"],
  ["me", "online"],
]);

// Offline (d) dan diri sendiri tidak masuk; online dulu, lalu away; nama menjadi pemecah seri.
assert.deepEqual(
  pilihAnggotaHadir(["d", "a", "me", "c", "b"], peta, "me", nama).map((x) => [x.id, x.status]),
  [
    ["b", "online"],
    ["c", "online"],
    ["a", "away"],
  ]
);
// Id kembar muncul sekali; peta kosong = daftar kosong.
assert.equal(pilihAnggotaHadir(["b", "b"], peta, "me", nama).length, 1);
assert.deepEqual(pilihAnggotaHadir(["a", "b"], new Map(), "me", nama), []);

console.log("anggota-hadir: ok");
