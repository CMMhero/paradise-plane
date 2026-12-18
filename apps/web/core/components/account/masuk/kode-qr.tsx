/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gambar kode QR
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { encode } from "uqr";
import { jalurQr } from "@/lib/masuk";

type Props = {
  value: string;
  label: string;
  className?: string;
};

/** QR hitam di atas putih apa pun temanya: kamera ponsel membaca kontras itu paling cepat. */
export function KodeQr({ value, label, className }: Props) {
  const sumber = useMemo(() => {
    const { size, data } = encode(value, { ecc: "M", border: 2 });
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
      `<rect width="${size}" height="${size}" fill="#fff"/><path d="${jalurQr(data)}" fill="#000"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, [value]);

  return <img src={sumber} alt={label} className={className} draggable={false} />;
}
