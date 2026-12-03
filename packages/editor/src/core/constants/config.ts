/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { EXTENSION_MIME_TYPES } from "@plane/constants";
// types
import type { TDisplayConfig } from "@/types";

export const DEFAULT_DISPLAY_CONFIG: TDisplayConfig = {
  fontSize: "large-font",
  fontStyle: "sans-serif",
  lineSpacing: "regular",
  wideLayout: false,
};

export const ACCEPTED_IMAGE_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

/**
 * Paradise: derived from the shared extension table so it cannot drift from the
 * server list again. The extras are server-accepted types no extension maps to:
 * `text/xml` and `audio/x-midi` are what some browsers report, and
 * `application/octet-stream` is what an unknown extension resolves to.
 */
export const ACCEPTED_ATTACHMENT_MIME_TYPES: string[] = Array.from(
  new Set([...Object.values(EXTENSION_MIME_TYPES), "text/xml", "audio/x-midi", "application/octet-stream"])
);
