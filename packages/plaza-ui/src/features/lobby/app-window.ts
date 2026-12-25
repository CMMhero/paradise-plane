/**
 * Spread on the box a panel's content sits in: what is inside lays itself out for that box's width
 * instead of the screen's (theme/window.css).
 */
export const APP_WINDOW = {
  "data-app-window": "",
  style: { containerName: "app-window", containerType: "inline-size" },
} as const;
