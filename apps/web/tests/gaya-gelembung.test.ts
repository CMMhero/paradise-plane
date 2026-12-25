/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: rupa gelembung obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@/components/plaza/plaza-cosmetics", () => ({ usePlazaChatBubble: () => null }));

import { useGayaGelembung } from "@/app/(all)/[workspaceSlug]/(projects)/chat/gaya-gelembung";

describe("chat bubble corners", () => {
  it("are the same on all four sides, wherever the message sits and whoever sent it", () => {
    for (const pengirim of ["ani", null])
      for (const dariSaya of [true, false])
        for (const akhirKelompok of [true, false])
          for (const kartu of [true, false])
            for (const dihapus of [true, false]) {
              const { className } = useGayaGelembung({ pengirim, dariSaya, akhirKelompok, kartu, dihapus });
              expect(className.match(/rounded-\S+/g)).toEqual(["rounded-overlay"]);
            }
  });
});
