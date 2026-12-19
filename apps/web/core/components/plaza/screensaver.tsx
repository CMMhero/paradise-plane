/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: screensaver Display di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { observer } from "mobx-react";
// plaza imports (tiny entry: idle detector and settings only, see vite.config.ts)
import { useScreensaver } from "@plaza/ui/screensaver";
// hooks
import { usePlazaAvailability, plazaTokens } from "@/hooks/use-plaza";
// lib
import { attachScreensaverDisplay, screensaverAvailable } from "@/lib/plaza-screensaver";

// Display dimuat malas saat pertama muncul, jadi tidak ikut bundel utama Space.
const loadMount = () => import("@plaza/ui").then((m) => m.mountPlazaScreensaver);

type TOverlayProps = { workspaceSlug: string };
type TScreensaverProps = TOverlayProps & {
  /** Ada panggilan (berdering, tersambung, dst.): layar tidak muncul, dan yang sedang tampil ditutup. */
  callActive: boolean;
};

/** Display layar penuh di atas halaman apa pun. Masukan apa pun menutupnya (lihat `useScreensaver`). */
function Overlay({ workspaceSlug }: TOverlayProps) {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!host.current) return;
    return attachScreensaverDisplay(host.current, loadMount, {
      basePath: `/${workspaceSlug}/plaza`,
      workspaceSlug,
      getToken: plazaTokens.getToken,
    });
  }, [workspaceSlug]);

  return createPortal(
    // motion-safe: tanpa gerak bila orangnya meminta pengurangan gerak, layar langsung muncul.
    <div
      data-screensaver
      className={`fixed inset-0 z-[2147483000] bg-black motion-safe:transition-opacity motion-safe:duration-700 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div ref={host} className="size-full" />
    </div>,
    document.body
  );
}

/**
 * Dipasang SEKALI di layout workspace (bukan di rute Display, halaman masuk, atau God Mode, yang
 * berada di luar layout ini). Selama setelannya mati, tidak ada pendengar masukan dan tidak ada
 * timer; yang berjalan hanya pendengar tombol "Preview now".
 */
export const PlazaScreensaver = observer(function PlazaScreensaver({ workspaceSlug, callActive }: TScreensaverProps) {
  const { availability, features } = usePlazaAvailability();
  const { showing } = useScreensaver({
    available: screensaverAvailable(availability, features),
    callActive,
  });
  return showing ? <Overlay workspaceSlug={workspaceSlug} /> : null;
});
