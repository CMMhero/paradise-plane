/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: screensaver Display di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPlazaFeature } from "@plane/types";
import type { TPlazaAvailability } from "@/lib/plaza-token";
import { isPlazaFeatureOn } from "@/lib/plaza-features";

/** Screensaver hanya jalan bila Plaza terbuka bagi orang ini dan fitur Display menyala. */
export const screensaverAvailable = (
  availability: TPlazaAvailability | undefined,
  features: readonly TPlazaFeature[] | undefined
) => availability === "available" && isPlazaFeatureOn(features, "display");

/**
 * Memasang Display ke `container` begitu kodenya selesai dimuat. Kode Plaza dimuat malas supaya
 * tidak masuk bundel utama; bila overlay sudah ditutup sebelum kodenya datang, tidak ada yang
 * dipasang. Hasilnya fungsi pembersih.
 */
export function attachScreensaverDisplay<Props>(
  container: HTMLElement,
  load: () => Promise<(container: HTMLElement, props: Props) => () => void>,
  props: Props
): () => void {
  let disposed = false;
  let detach: (() => void) | null = null;
  load()
    .then((mount) => {
      if (!disposed) detach = mount(container, props);
      return undefined;
    })
    .catch(() => {
      // Gagal memuat (offline): layar tetap hitam, dan masukan apa pun menutupnya.
    });
  return () => {
    disposed = true;
    detach?.();
    detach = null;
  };
}
