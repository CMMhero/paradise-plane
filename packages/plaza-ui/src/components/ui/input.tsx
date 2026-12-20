import * as React from "react";
import { cn } from "../../lib/utils";

/** Plaza's text field: 40px on a phone (16px text so iOS does not zoom), 36px from `sm`. */
const inputClass =
  "h-10 w-full min-w-0 rounded-lg border bg-surface-1 px-3 text-14 text-primary outline-none transition-colors placeholder:text-placeholder file:border-0 file:bg-transparent file:text-14 file:font-medium focus-visible:ring-3 focus-visible:ring-accent-strong/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-strong aria-invalid:ring-3 aria-invalid:ring-danger-strong/20 max-sm:text-16 sm:h-9";

/** `forwardRef` so callers (focus on open, Radix `asChild`) can reach the element under React 18. */
const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(function Input(
  { className, type, ...props },
  ref,
) {
  return <input ref={ref} type={type} data-slot="input" className={cn(inputClass, className)} {...props} />;
});

export { Input, inputClass };
