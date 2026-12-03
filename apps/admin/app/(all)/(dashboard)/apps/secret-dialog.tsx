/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Button } from "@plane/propel/button";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { EModalWidth, ParadiseModal } from "@/components/common/paradise-ui";
import { CopyButton } from "./copy-button";

/**
 * Shows a client secret once. The secret lives only in the parent's local state
 * for as long as this dialog is open; closing it drops the value.
 */
export function SecretDialog({
  appName,
  secret,
  onClose,
}: {
  appName: string;
  secret: string | null;
  onClose: () => void;
}) {
  const { s, fill } = useGodmodeStrings();
  return (
    <ParadiseModal
      isOpen={secret !== null}
      onClose={onClose}
      width={EModalWidth.LG}
      title={fill(s.apps.secret_title, { name: appName })}
      closeLabel={s.apps.secret_done}
      footer={
        <Button variant="primary" size="base" onClick={onClose}>
          {s.apps.secret_done}
        </Button>
      }
    >
      <p className="rounded-card border border-warning-subtle bg-warning-subtle px-3 py-2 text-13 text-warning-primary">
        {s.apps.secret_warning}
      </p>
      <div className="mt-4 space-y-1">
        <span className="block text-12 font-medium text-secondary">{s.apps.secret_label}</span>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 rounded-card border border-subtle bg-layer-1 px-3 py-2 font-mono text-12 break-all text-primary select-all">
            {secret ?? ""}
          </code>
          <CopyButton value={secret ?? ""} />
        </div>
      </div>
    </ParadiseModal>
  );
}
