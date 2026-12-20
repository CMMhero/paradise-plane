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
        "flex field-sizing-content min-h-16 w-full rounded-lg border bg-surface-1 px-3 py-2 text-14 text-primary outline-none transition-colors placeholder:text-placeholder focus-visible:ring-3 focus-visible:ring-accent-strong/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-strong aria-invalid:ring-3 aria-invalid:ring-danger-strong/20 max-sm:text-16",
        className,
      )}
      {...props}
    />
  );
});

export { Textarea };
