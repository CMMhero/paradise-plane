/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";

type Props = { title: string; description?: string; children: ReactNode };

export function WizardSection({ title, description, children }: Props) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-h6-medium text-primary">{title}</h3>
      {description && <p className="text-body-xs-regular text-tertiary">{description}</p>}
      <div className="mt-2 flex flex-col gap-y-1">{children}</div>
    </section>
  );
}
