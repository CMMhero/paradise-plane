import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../ui/button";
import { usePlazaLocation } from "../../plaza-context";

type Props = {
  title: string;
  number: number | undefined;
  intro: string;
  error: Error | null;
  onRetry: () => void;
  children: React.ReactNode;
};

/** Header, loading and error states shared by every game page. */
export function GamePageFrame({ title, number, intro, error, onRetry, children }: Props) {
  const { href } = usePlazaLocation();
  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link to={href("/games")} className="flex w-fit items-center gap-1 text-14 text-secondary hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden />
          Games
        </Link>
        <h1 className="text-24 font-semibold tracking-tight">
          {title}
          {number !== undefined && <span className="ml-2 text-secondary tabular-nums">#{number}</span>}
        </h1>
        <p className="max-w-prose text-14 text-secondary">{intro}</p>
      </header>
      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-layer-1 p-5">
          <p className="text-14">Today's puzzle didn't load.</p>
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
