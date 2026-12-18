import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { usePlazaLocation } from "../plaza-context";

export function NotFoundPage() {
  const { href } = usePlazaLocation();
  return (
    <section className="flex flex-col items-start gap-3">
      <h1 className="text-24 font-semibold tracking-tight">Page not found</h1>
      <p className="text-secondary">There is nothing at this address.</p>
      <Button asChild variant="outline">
        <Link to={href("/")}>Back to Home</Link>
      </Button>
    </section>
  );
}
