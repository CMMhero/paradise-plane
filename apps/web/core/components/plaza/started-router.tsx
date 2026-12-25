/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman Space di dalam lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * A router provider for a window that opens inside a busy page.
 * - RouterProvider listens to its router only after its first paint. When the page's code is already
 *   loaded, the router can be ready before that, and the window would wait for news it had missed.
 *   So the provider mounts once the router is ready.
 * - It shows a new page in a React transition, which the lobby's constant updates keep pushing back.
 *   Here the page shows at once; what is still loading waits behind `fallback`.
 */

import type { ComponentProps, ReactNode } from "react";
import { Suspense, useLayoutEffect, useState } from "react";
import { RouterProvider } from "react-router";

type Router = ComponentProps<typeof RouterProvider>["router"];

export function StartedRouter({ router, fallback }: { router: Router; fallback: ReactNode }) {
  const [ready, setReady] = useState(router.state.initialized);
  useLayoutEffect(() => {
    if (router.state.initialized) return setReady(true);
    return router.subscribe((state) => state.initialized && setReady(true));
  }, [router]);
  if (!ready) return fallback;
  return (
    <Suspense fallback={fallback}>
      <RouterProvider router={router} useTransitions={false} />
    </Suspense>
  );
}
