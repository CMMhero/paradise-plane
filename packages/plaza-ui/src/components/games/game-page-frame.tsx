import { Card } from "../ui/card";
import { LoadError } from "../ui/load-state";
import { PageHeader } from "../ui/page-header";
import { usePlazaLocation } from "../../plaza-context";

type Props = {
  title: string;
  number: number | undefined;
  error: Error | null;
  onRetry: () => void;
  children: React.ReactNode;
};

/** Header, loading and error states shared by every game page. */
export function GamePageFrame({ title, number, error, onRetry, children }: Props) {
  const { href } = usePlazaLocation();
  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: href("/games"), label: "Games" }}
        title={
          <>
            {title}
            {number !== undefined && <span className="ml-2 text-secondary tabular-nums">#{number}</span>}
          </>
        }
      />
      {error ? (
        <Card>
          <LoadError onRetry={onRetry}>The game did not load.</LoadError>
        </Card>
      ) : (
        children
      )}
    </section>
  );
}
