import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 max-sm:min-w-10 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-14 font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-accent-strong focus-visible:ring-3 focus-visible:ring-accent-strong/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger-strong aria-invalid:ring-3 aria-invalid:ring-danger-strong/20 dark:aria-invalid:border-danger-strong/50 dark:aria-invalid:ring-danger-strong/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-accent-primary text-on-color hover:bg-accent-primary/80",
        outline:
          "border-subtle bg-surface-1 hover:bg-layer-2 hover:text-primary aria-expanded:bg-layer-2 aria-expanded:text-primary dark:border-strong dark:bg-layer-2/30 dark:hover:bg-layer-2/50",
        secondary: "bg-layer-2 text-primary hover:bg-layer-2-hover aria-expanded:bg-layer-2 aria-expanded:text-primary",
        ghost:
          "hover:bg-layer-2 hover:text-primary aria-expanded:bg-layer-2 aria-expanded:text-primary dark:hover:bg-layer-2/50",
        destructive:
          "bg-danger-primary/10 text-danger-primary hover:bg-danger-primary/20 focus-visible:border-danger-strong/40 focus-visible:ring-danger-strong/20 dark:bg-danger-primary/20 dark:hover:bg-danger-primary/30 dark:focus-visible:ring-danger-strong/40",
        link: "text-accent-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 max-sm:h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 max-sm:h-10 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-12 in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 max-sm:h-10 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 max-sm:h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8 max-sm:size-10",
        "icon-xs":
          "size-6 max-sm:size-10 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 max-sm:size-10 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9 max-sm:size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentPropsWithoutRef<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

/** `forwardRef` because Radix triggers (`asChild`) hand it a ref, which React 18 drops otherwise. */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "default", size = "default", asChild = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
});

export { Button, buttonVariants };
