/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tombol tutup pemberitahuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import * as React from "react";
import { CloseIcon } from "../icons/actions/close-icon";
import { cn } from "../utils/classname";

type Props = {
  "aria-label": string;
  onClick: () => void;
  className?: string;
};

/** Tombol tutup sebuah pemberitahuan: 44px untuk jari maupun tetikus, gambarnya tetap 16px. */
export function DismissButton({ className, ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-popover text-icon-secondary outline-none hover:text-icon-primary focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:ring-inset",
        className
      )}
    >
      <CloseIcon strokeWidth={1.5} width={16} height={16} aria-hidden />
    </button>
  );
}
