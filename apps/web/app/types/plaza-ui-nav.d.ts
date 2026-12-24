/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// `@plaza/ui/nav` is a Vite alias (vite.config.ts) for packages/plaza-ui/src/data/nav.ts,
// so the sidebar gets Plaza's area list without pulling in the rest of Plaza.
// Its types are the ones @plaza/ui exports. See paradise/PLAZA.md.
declare module "@plaza/ui/nav" {
  export {
    plazaActions,
    plazaActionsFor,
    plazaDestinations,
    plazaDestinationsFor,
    plazaNav,
    plazaNavFor,
    type PlazaAction,
    type PlazaDestination,
    type PlazaIconName,
    type PlazaNavItem,
  } from "@plaza/ui";
}
