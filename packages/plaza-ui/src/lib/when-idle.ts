/** Resolves once the page has a moment to spare, after `mostMs` at the latest; at once where nothing can tell. */
export const whenIdle = (mostMs = 2_000): Promise<void> =>
  new Promise((resolve) => {
    // Safari has no idle callback.
    if (typeof requestIdleCallback !== "function") setTimeout(resolve, 50);
    else requestIdleCallback(() => resolve(), { timeout: mostMs });
  });
