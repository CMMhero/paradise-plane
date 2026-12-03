/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: pemeriksaan nama tampilan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Jalankan dari akar repo:
 *   pnpm dlx tsx packages/utils/src/validation.check.ts
 */

import assert from "node:assert/strict";
import { normalizeDisplayName, validateDisplayName } from "./validation";

assert.equal(validateDisplayName("Budi Santoso"), true, "a space between words is allowed");
assert.equal(validateDisplayName("Budi Santoso Jr."), true, "several words are allowed");
assert.equal(validateDisplayName("Budi "), true, "a trailing space while typing is not an error");
assert.equal(validateDisplayName("  Budi   Santoso "), true, "extra spaces are collapsed, not rejected");
assert.equal(validateDisplayName("josé_123"), true, "the old single-word names still pass");
assert.notEqual(validateDisplayName("Budi <script>"), true, "injection characters are still rejected");
assert.notEqual(validateDisplayName("Budi @ Santoso"), true, "symbols outside the allowed set are still rejected");
assert.equal(normalizeDisplayName("  Budi   Santoso "), "Budi Santoso", "the saved value is trimmed and collapsed");

console.log("validation.check.ts: ok");
