import * as React from "react";
import { cn } from "../../lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentPropsWithoutRef<"textarea">>(function Textarea(
  { className, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md bg-layer-transparent-hover text-primary outline-none transition-[background-color,box-shadow] hover:bg-layer-transparent-active focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-danger-strong px-3 py-2 text-13 placeholder:text-placeholder max-sm:text-16",
        className,
      )}
      {...props}
    />
  );
});

export { Textarea };
