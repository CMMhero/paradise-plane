/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Layar penuh: sengaja di luar layout workspace dan (projects), jadi tidak ada
 * navbar, rel aplikasi, sidebar, atau padding Space di sekelilingnya. Hanya
 * sesi yang dijaga.
 */

import { Outlet } from "react-router";
import { AuthenticationWrapper } from "@/lib/wrappers/authentication-wrapper";

export default function PlazaStandbyLayout() {
  return (
    <AuthenticationWrapper>
      <Outlet />
    </AuthenticationWrapper>
  );
}
