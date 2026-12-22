import * as React from "react";
import { cn } from "../../lib/utils";

/** Plaza's text field: 40px on a phone (16px text so iOS does not zoom), 36px from `sm`. */
const inputClass =
  "h-10 w-full min-w-0 rounded-md bg-layer-transparent-hover text-primary outline-none transition-[background-color,box-shadow] hover:bg-layer-transparent-active focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-danger-strong px-3 text-13 placeholder:text-placeholder file:border-0 file:bg-transparent file:text-13 file:font-medium max-sm:text-16 sm:h-9";

/** `forwardRef` so callers (focus on open, Radix `asChild`) can reach the element under React 18. */
const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(function Input(
  { className, type, ...props },
  ref,
) {
  return <input ref={ref} type={type} data-slot="input" className={cn(inputClass, className)} {...props} />;
});

export { Input, inputClass };
