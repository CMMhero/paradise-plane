/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { cn } from "@plane/ui";

type Props = {
  className?: string;
  control?: React.ReactNode;
  description?: React.ReactNode;
  title?: React.ReactNode;
  /** The sheet header already names the section on phones; hide the repeated title and description there. */
  hideTextOnPhone?: boolean;
};

export function ProfileSettingsHeading({ className, control, description, title, hideTextOnPhone = false }: Props) {
  return (
    <div className={cn("flex flex-col items-start justify-between gap-4 md:flex-row md:items-center", className)}>
      <div className={cn("flex min-w-0 flex-col items-start gap-1", hideTextOnPhone && "max-md:hidden")}>
        {title && <h6 className="text-h6-medium text-primary">{title}</h6>}
        {description && <p className="text-body-xs-regular text-tertiary">{description}</p>}
      </div>
      {control && <div className="max-w-full shrink-0">{control}</div>}
    </div>
  );
}
