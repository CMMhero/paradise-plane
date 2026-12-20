/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode follows the Space theme
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * The signed-in admin's `Profile.theme`, the same field Space reads and writes
 * (light/dark/contrast/custom plus the KEP-64 display preferences), through
 * GET/PATCH /api/instances/admins/me/preferences/.
 *
 * Before sign-in God Mode has no profile to read, so it uses the theme next-themes
 * keeps in localStorage ("theme"). God Mode is served from the Space origin
 * (/god-mode/), so that is the value Space last set in this browser.
 */

import { useCallback, useEffect, useRef } from "react";
import { observer } from "mobx-react";
import { useTheme as useNextTheme } from "next-themes";
import useSWR from "swr";
import { create } from "axios";
import { API_BASE_URL } from "@plane/constants";
import type { IUserTheme } from "@plane/types";
import { applyCustomTheme, bacaTampilan, clearCustomTheme, sidikTampilan, terapkanTampilan } from "@plane/utils";
import { useUser } from "@/hooks/store";

const http = create({ baseURL: API_BASE_URL, withCredentials: true });
const PREFS_URL = "/api/instances/admins/me/preferences/";
const KUNCI_SWR = "GOD_MODE_PROFILE_THEME";

type TProfileTheme = Partial<IUserTheme>;

export function useProfileTheme() {
  const { isUserLoggedIn } = useUser();
  const { data, mutate } = useSWR(
    isUserLoggedIn ? KUNCI_SWR : null,
    async () => (await http.get<{ theme: TProfileTheme }>(PREFS_URL)).data.theme ?? {},
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  /** Save part of `theme`; the screen changes first, the profile follows. */
  const save = useCallback(
    async (partial: TProfileTheme) => {
      await mutate(
        async (now) => {
          const { data: saved } = await http.patch<{ theme: TProfileTheme }>(PREFS_URL, { theme: partial });
          return saved.theme ?? { ...now, ...partial };
        },
        { optimisticData: (now) => ({ ...now, ...partial }), rollbackOnError: true, revalidate: false }
      );
    },
    [mutate]
  );

  return { theme: data, save };
}

/**
 * Applies the profile theme once per signed-in admin, like Space's StoreWrapper:
 * next-themes takes the saved theme, a custom palette is applied, and the display
 * preferences become attributes on <html>. Renders nothing.
 */
export const ProfileThemeSync = observer(function ProfileThemeSync() {
  const { setTheme } = useNextTheme();
  const { currentUser } = useUser();
  const { theme } = useProfileTheme();
  const appliedFor = useRef<string | undefined>(undefined);
  const previous = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!theme || !currentUser?.id || appliedFor.current === currentUser.id) return;
    appliedFor.current = currentUser.id;
    if (theme.theme) setTheme(theme.theme);
  }, [theme, currentUser?.id, setTheme]);

  useEffect(() => {
    const now = theme?.theme;
    if (now === "custom" && theme?.primary && theme.background && theme.darkPalette !== undefined)
      applyCustomTheme(theme.primary, theme.background, theme.darkPalette ? "dark" : "light");
    else if (previous.current === "custom" && now !== "custom") clearCustomTheme();
    previous.current = now;
  }, [theme?.theme, theme?.primary, theme?.background, theme?.darkPalette]);

  const sidik = sidikTampilan(theme);
  useEffect(() => {
    if (theme) terapkanTampilan(bacaTampilan(theme));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sidik stands for the display values
  }, [sidik]);

  return null;
});
