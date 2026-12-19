import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { PageHeader } from "../components/ui/page-header";
import { usePlazaLocation } from "../plaza-context";

export function NotFoundPage() {
  const { home } = usePlazaLocation();
  return (
    <section className="flex flex-col items-start gap-4">
      <PageHeader title="Page not found" />
      <Button asChild variant="outline">
        <Link to={home}>Back to Home</Link>
      </Button>
    </section>
  );
}
