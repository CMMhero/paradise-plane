import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Toggle as TogglePrimitive } from "radix-ui";
import { cn } from "../../lib/utils";

const toggleVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-13 font-medium whitespace-nowrap text-secondary transition-colors outline-none hover:bg-layer-transparent-active hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-strong disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent-subtle data-[state=on]:text-accent-primary [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "bg-layer-transparent-hover",
      },
      size: {
        default: "h-8 min-w-8 px-2 max-sm:h-10",
        sm: "h-7 min-w-7 px-1.5 max-sm:h-10",
        lg: "h-9 min-w-9 px-2.5 max-sm:h-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root data-slot="toggle" className={cn(toggleVariants({ variant, size, className }))} {...props} />
  );
}

export { Toggle, toggleVariants };
