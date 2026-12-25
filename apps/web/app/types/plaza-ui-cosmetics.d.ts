/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// `@plaza/ui/cosmetics` is a Vite alias (vite.config.ts) for
// packages/plaza-ui/src/components/cosmetics/index.ts: Plaza's styled names, avatar rings and
// card frames without the rest of Plaza. @plaza/ui does not export that path, and pointing a
// tsconfig "paths" entry at the vendored source trips TS6307, so what Space uses is
// typed here by hand. Keep in step with the vendored files on `pnpm plaza:sync`.
declare module "@plaza/ui/cosmetics" {
  import type { CSSProperties, ReactNode } from "react";

  export function StyledName(props: {
    nameStyle: string;
    children: ReactNode;
    className?: string;
    as?: "span" | "strong" | "div";
  }): ReactNode;

  export function AvatarBorder(props: {
    border: string;
    size?: number;
    children: ReactNode;
    className?: string;
  }): ReactNode;

  /** What the element that is the bubble gets; null for `classic` and ids this build does not know. */
  export function chatBubbleProps(options: {
    style: string | null | undefined;
    colour?: string | null;
    mine?: boolean;
    tail?: boolean;
  }): { className: string; style: CSSProperties; "data-bubble": string } | null;

  /** The worn background, softened, filling the positioned box around it. Behind the app's panels. */
  export function AppBackdrop(props: { background: string }): ReactNode;

  export function ProfileFrame(props: {
    cardStyle: string;
    background: string;
    children: ReactNode;
    className?: string;
  }): ReactNode;
}
