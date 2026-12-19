import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Space's surface: a bordered, rounded layer. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl border bg-layer-1 p-4 sm:p-5", className)} {...props} />;
}

/**
 * A titled card. The title is `h2`; `action` sits on its right. A section with no title is a plain
 * `Card`.
 */
export function Section({
  title,
  action,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & { title: ReactNode; action?: ReactNode }) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-xl border bg-layer-1 p-4 sm:p-5", className)} {...props}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h2 className="text-14 font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
