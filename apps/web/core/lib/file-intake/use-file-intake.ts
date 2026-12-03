/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu pintu lampiran (pilih, seret, tempel)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Tiga sumber berkas (pemilih, seret-lepas, tempel) menghasilkan `File[]` yang
 * sama dan diantar ke satu `onFiles` milik tiap tempat. Batas jumlah, ukuran,
 * dan tipe tetap urusan `onFiles` dan server, jadi pemilih sengaja tanpa
 * `accept`: filter di sini akan menyembunyikan tipe yang sebenarnya diizinkan.
 */

import { useCallback, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, DragEvent } from "react";
import { berkasDariTempel, seretBerkas } from "./berkas-masuk";

type TFileIntakeOptions = {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
};

export function useFileIntake({ onFiles, multiple = true, disabled = false }: TFileIntakeOptions) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const take = (files: File[]) => {
    if (disabled || files.length === 0) return;
    onFiles(multiple ? files : files.slice(0, 1));
  };

  const open = useCallback(() => {
    if (!disabled) inputRef.current?.click();
  }, [disabled]);

  const inputProps = {
    ref: inputRef,
    type: "file" as const,
    multiple,
    hidden: true,
    tabIndex: -1,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      // Copy first: clearing the input also empties its FileList, and without
      // clearing, picking the same file again (the usual retry) fires nothing.
      const files = Array.from(e.target.files ?? []);
      e.target.value = "";
      take(files);
    },
  };

  // A handler further in (the rich text editor, the chat textarea) that already
  // took the event marks it with preventDefault; the root must not take it twice.
  const rootProps = {
    onDragEnter: (e: DragEvent<HTMLElement>) => {
      if (disabled || e.defaultPrevented || !seretBerkas(e.dataTransfer)) return;
      e.preventDefault();
      setIsDragging(true);
    },
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (disabled || e.defaultPrevented || !seretBerkas(e.dataTransfer)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      // Entering a child also fires dragleave; only a real exit counts.
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setIsDragging(false);
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      setIsDragging(false);
      if (disabled || e.defaultPrevented || !seretBerkas(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      take(Array.from(e.dataTransfer.files));
    },
    onPaste: (e: ClipboardEvent<HTMLElement>) => {
      if (disabled || e.defaultPrevented) return;
      const files = berkasDariTempel(e.clipboardData);
      if (files.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      take(files);
    },
  };

  return { open, inputProps, rootProps, isDragging };
}
