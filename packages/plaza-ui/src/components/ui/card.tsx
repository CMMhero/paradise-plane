import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Space's surface: a rounded layer with no border. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("min-w-0 rounded-xl bg-layer-1 p-4 sm:p-5", className)} {...props} />;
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
    <section className={cn("flex min-w-0 flex-col gap-3 rounded-xl bg-layer-1 p-4 sm:p-5", className)} {...props}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 text-14 font-semibold [overflow-wrap:anywhere]">{title}</h2>
        {action && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}
