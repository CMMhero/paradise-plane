import { House } from "lucide-react";
import { StreakWidget } from "../../components/streak/streak-widget";

export function HomePage() {
  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <House className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Home</h1>
          <p className="text-secondary">Your day in Plaza at a glance.</p>
        </div>
      </header>
      <StreakWidget />
    </section>
  );
}
