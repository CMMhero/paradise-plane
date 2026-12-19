/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bagian bersama tile bawaan Space di papan Home
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import Link from "next/link";
// plane imports
import { cn } from "@plane/utils";

export type TTileProps = {
  workspaceSlug: string;
  /** Ukuran tile dalam sel grid (kolom 1..4, baris ~136px). */
  size: { w: number; h: number };
};

/** Tile 1x1: satu angka besar dengan keterangan pendek, papan tidak menggambar judul. */
export const isCompactTile = (size: TTileProps["size"]) => size.w * size.h === 1;

/** Berapa baris daftar yang muat: ~136px per sel tinggi, dikurangi kaki "View all". */
export const rowsForSize = (size: TTileProps["size"], rowHeightCells = 2) =>
  Math.max(1, Math.floor(size.h * rowHeightCells));

export function CompactTile({
  label,
  value,
  caption,
  href,
}: {
  label: string;
  value: ReactNode;
  caption: string;
  /** Where the number leads; none when Space has no page for it (Favorites live in the sidebar). */
  href?: string;
}) {
  const content = (
    <>
      <span className="text-11 font-semibold tracking-wide text-placeholder uppercase">{label}</span>
      <span className="flex flex-col">
        <span className="text-28 leading-none font-semibold text-primary">{value}</span>
        <span className="mt-1 truncate text-13 text-secondary">{caption}</span>
      </span>
    </>
  );
  if (!href) return <div className="flex h-full flex-col justify-between">{content}</div>;
  return (
    <Link href={href} className="flex h-full flex-col justify-between rounded-md hover:bg-layer-transparent-hover">
      {content}
    </Link>
  );
}

export function TileEmpty({ text }: { text: string }) {
  return <p className="py-2 text-13 text-secondary">{text}</p>;
}

export function TileSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-6 animate-pulse rounded-md bg-layer-1" />
      ))}
    </div>
  );
}

export function TileViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mt-auto block rounded-md px-1.5 py-1 text-13 font-medium text-accent-primary hover:bg-layer-transparent-hover"
    >
      {label}
    </Link>
  );
}

/** Wadah daftar: mengisi tile dan menggulir vertikal di dalamnya. */
export function TileList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex h-full min-h-0 flex-col gap-0.5 overflow-y-auto", className)}>{children}</div>;
}

export const tileRowClass =
  "flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-13 text-primary hover:bg-layer-transparent-hover";
