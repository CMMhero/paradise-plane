/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ponsel menyetujui komputer masuk (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Outlet } from "react-router";
import type { Route } from "./+types/layout";

export default function QrApprovalLayout() {
  return <Outlet />;
}

export const meta: Route.MetaFunction = () => [{ title: "Sign in on another device - Space Paradise Perkasa" }];
