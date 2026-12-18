/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: saklar cara masuk tanpa kata sandi (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import type { TInstanceAuthenticationMethodKeys } from "@plane/types";
import { ToggleSwitch } from "@plane/ui";
import { useInstance } from "@/hooks/store";

type Props = {
  configKey: Extract<
    TInstanceAuthenticationMethodKeys,
    "ENABLE_PASSKEY_LOGIN" | "ENABLE_TOTP_LOGIN" | "ENABLE_QR_LOGIN"
  >;
  label: string;
  disabled: boolean;
  updateConfig: (key: TInstanceAuthenticationMethodKeys, value: string) => void;
};

/** Bawaan server "1": baris yang belum ada berarti menyala. */
export const MasukConfigSwitch = observer(function MasukConfigSwitch({
  configKey,
  label,
  disabled,
  updateConfig,
}: Props) {
  const { formattedConfig } = useInstance();
  const hidup = (formattedConfig?.[configKey] ?? "1") === "1";
  return (
    <ToggleSwitch
      value={hidup}
      onChange={() => updateConfig(configKey, hidup ? "0" : "1")}
      size="sm"
      disabled={disabled}
      label={label}
    />
  );
});
