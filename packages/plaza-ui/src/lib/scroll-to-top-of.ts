/**
 * Brings `el` to the top of the box it scrolls in, and moves nothing else. `scrollIntoView` also scrolls
 * the clipped boxes around that one: in the lobby it pushed the panel's header and the room out of view.
 */
export function scrollToTopOf(el: HTMLElement | null, behavior: ScrollBehavior = "auto"): void {
  if (!el) return;
  let box = el.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  const scroller = box ?? document.scrollingElement;
  if (!scroller) return;
  const edge = box ? box.getBoundingClientRect().top + box.clientTop : 0;
  const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const top = scroller.scrollTop + el.getBoundingClientRect().top - edge - margin;
  if (typeof scroller.scrollTo === "function") scroller.scrollTo({ top, behavior });
  else scroller.scrollTop = top;
}
