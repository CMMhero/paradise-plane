import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft } from "lucide-react";
import { cn } from "../../lib/utils";

type Props = {
  title: ReactNode;
  /** One line, only when it stops a mistake. Everything else belongs in a tooltip. */
  subtitle?: ReactNode;
  /** Link above the title, for a page one level below an area. */
  back?: { to: string; label: string };
  actions?: ReactNode;
  className?: string;
};

/** The one page header: a compact title row with room for actions on the right (below it on a phone). */
export function PageHeader({ title, subtitle, back, actions, className }: Props) {
  return (
    <header className={cn("flex flex-col gap-1", className)}>
      {back && (
        <Link
          to={back.to}
          className="-ml-1 inline-flex h-10 w-fit items-center gap-0.5 rounded-md px-1 text-13 sm:h-8 text-secondary hover:text-primary"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-18 leading-7 font-semibold tracking-tight">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <p className="text-13 text-secondary">{subtitle}</p>}
    </header>
  );
}
