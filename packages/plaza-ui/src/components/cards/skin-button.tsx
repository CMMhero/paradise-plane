import { forwardRef, type ComponentPropsWithoutRef } from "react";

/**
 * A plain button for the binder's own skin (tabs, page turns, cover swatches), which brings its
 * full CSS in `collection-book.css`. Everything else in Plaza uses `ui/Button`.
 */
export const SkinButton = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(function SkinButton(
  { type = "button", ...props },
  ref,
) {
  // oxlint-disable-next-line react/forbid-elements -- the binder skin styles this element itself, like the Display tiles
  return <button ref={ref} type={type} {...props} />;
});
