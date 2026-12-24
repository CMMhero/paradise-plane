/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: the real Plaza Collection, shop and pack opening, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Plaza's own components over a pretend member that lives in this tab (`@plaza/ui/studio`): nothing
 * is saved, paid or sent. It starts when opened, so the page does not ask Plaza for the catalog on every visit.
 */

import { lazy, Suspense, useState } from "react";
import { Button } from "@plane/propel/button";
import { InstancePlazaCatalogService } from "@plane/services";
import type { StudioPack } from "@plaza/ui/studio";

const PlazaStudio = lazy(() => import("@plaza/ui/studio").then((m) => ({ default: m.PlazaStudio })));

const service = new InstancePlazaCatalogService();
const loadCollection = () => service.studio();

const TEXT = {
  off: "Turn Plaza on and save the settings above to open the collection.",
  intro:
    "Browse every card, look, style and award, buy in the shop and open packs exactly as members do. It runs only in this tab: nothing is saved and nobody gets anything until you send a pack.",
  open: "Open the collection",
  loading: "Loading the collection from Plaza",
};

export function CollectionStudio({ enabled, onSend }: { enabled: boolean; onSend: (pack: StudioPack) => void }) {
  const [open, setOpen] = useState(false);
  if (!enabled) return <p className="text-13 text-tertiary">{TEXT.off}</p>;
  if (!open)
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-13 text-secondary">{TEXT.intro}</p>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          {TEXT.open}
        </Button>
      </div>
    );
  return (
    <Suspense fallback={<p className="text-13 text-tertiary">{TEXT.loading}</p>}>
      {/* `relative`: Plaza's screen-reader-only labels are absolute, and without an anchor here they
          stretch the layout's <main>, which could then scroll its own header away. */}
      <div className="relative">
        <PlazaStudio loadCollection={loadCollection} onSend={onSend} />
      </div>
    </Suspense>
  );
}
