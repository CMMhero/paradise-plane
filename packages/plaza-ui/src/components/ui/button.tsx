import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "group/button inline-flex max-w-full shrink-0 max-sm:min-w-10 items-center justify-center rounded-md text-13 font-medium whitespace-nowrap max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere] transition-[color,background-color,box-shadow,transform] outline-none select-none focus-visible:ring-2 focus-visible:ring-accent-strong active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-danger-strong [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-accent-primary text-on-color hover:bg-accent-primary-hover active:bg-accent-primary-active",
        // Space's tertiary look: a tint instead of a 1px frame. The tint is translucent, so the
        // button reads on a card (layer-1), a dialog (surface-1) and the canvas alike.
        outline:
          "bg-layer-transparent-hover text-primary hover:bg-layer-transparent-active aria-expanded:bg-layer-transparent-active",
        secondary:
          "bg-layer-transparent-active text-primary hover:bg-layer-transparent-selected aria-expanded:bg-layer-transparent-selected",
        ghost:
          "text-secondary hover:bg-layer-transparent-hover hover:text-primary active:bg-layer-transparent-active aria-expanded:bg-layer-transparent-active aria-expanded:text-primary",
        destructive:
          "bg-danger-subtle text-danger-primary hover:bg-danger-subtle-hover focus-visible:ring-danger-strong",
        link: "text-accent-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 max-sm:h-auto max-sm:min-h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 max-sm:h-auto max-sm:min-h-10 gap-1 rounded-sm px-2 text-12 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 max-sm:h-auto max-sm:min-h-10 gap-1 px-2.5 text-13 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 max-sm:h-auto max-sm:min-h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8 max-sm:size-10",
        "icon-xs":
          "size-6 max-sm:size-10 rounded-sm in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 max-sm:size-10",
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
