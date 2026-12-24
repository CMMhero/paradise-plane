/**
 * What every lobby panel gets on a touch screen, whatever draws it (Plaza's pages, the host's own
 * forms): 44px targets for the shared controls. Set on the panel's outer box, sheet or side column,
 * so a page shown in the lobby is right under a thumb without changing how it looks on its own.
 */
// Buttons are told by their variant: a menu's or tooltip's trigger renames their `data-slot`.
export const TOUCH_PANEL = [
  "pointer-coarse:[&_[data-variant][data-size]:not([data-variant=link]):not([data-dense])]:min-h-11",
  "pointer-coarse:[&_[data-variant][data-size^=icon]:not([data-dense])]:min-w-11",
  "pointer-coarse:[&_[data-slot=input]]:min-h-11",
  "pointer-coarse:[&_[data-slot=select-trigger]]:min-h-11",
  "pointer-coarse:[&_[data-slot=tabs-trigger]]:min-h-11",
  "pointer-coarse:[&_[data-slot=toggle-group-item]]:min-h-11",
  "pointer-coarse:[&_[data-slot=toggle]]:min-h-11",
  // A switch and a checkbox keep their size; the room round them answers too.
  "pointer-coarse:[&_[data-slot=switch]]:relative pointer-coarse:[&_[data-slot=switch]]:after:absolute pointer-coarse:[&_[data-slot=switch]]:after:-inset-x-1 pointer-coarse:[&_[data-slot=switch]]:after:-inset-y-3 pointer-coarse:[&_[data-slot=switch]]:after:content-['']",
  "pointer-coarse:[&_[data-slot=checkbox]]:relative pointer-coarse:[&_[data-slot=checkbox]]:after:absolute pointer-coarse:[&_[data-slot=checkbox]]:after:-inset-3.5 pointer-coarse:[&_[data-slot=checkbox]]:after:content-['']",
].join(" ");
