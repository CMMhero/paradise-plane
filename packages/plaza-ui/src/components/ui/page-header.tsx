import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft } from "lucide-react";
import { useEmbedded } from "../../features/lobby/apps/embedded";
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

/**
 * The one page header: a compact title row with room for actions on the right (below it on a phone).
 * In a lobby panel, whose own header already names the app, an area page keeps only its actions.
 */
export function PageHeader({ title, subtitle, back, actions, className }: Props) {
  const embedded = useEmbedded();
  if (embedded && !back)
    return actions ? (
      <div className={cn("flex max-w-full min-w-0 flex-wrap items-center gap-2", className)}>{actions}</div>
    ) : null;
  return (
    <header className={cn("flex min-w-0 flex-col gap-1", className)}>
      {back && (
        <Link
          to={back.to}
          className="-ml-1 inline-flex h-10 w-fit max-w-full min-w-0 items-center gap-0.5 rounded-md px-1 text-13 sm:h-8 text-secondary hover:text-primary"
        >
          <ChevronLeft className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{back.label}</span>
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-18 leading-7 font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
        {actions && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <p className="text-13 text-secondary [overflow-wrap:anywhere]">{subtitle}</p>}
    </header>
  );
}
