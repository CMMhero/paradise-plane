/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Copy } from "lucide-react";
// plane imports
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";

/** Copies `value` to the clipboard and says so in a toast. */
export function CopyButton({ value }: { value: string }) {
  const { s } = useGodmodeStrings();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setToast({ type: TOAST_TYPE.SUCCESS, title: s.apps.copied, message: "" });
    } catch {
      setToast({ type: TOAST_TYPE.ERROR, title: s.apps.copy_failed, message: "" });
    }
  };
  return (
    <Button variant="secondary" size="base" prependIcon={<Copy />} onClick={() => void copy()}>
      {s.apps.copy}
    </Button>
  );
}
