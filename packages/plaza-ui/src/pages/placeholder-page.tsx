import { ICONS, type NavItem } from "../data/nav";

export function PlaceholderPage({ item }: { item: NavItem }) {
  const Icon = ICONS[item.icon];
  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">{item.label}</h1>
          <p className="text-secondary">{item.summary}</p>
        </div>
      </header>
      <div className="rounded-xl border bg-layer-1 p-5">
        <h2 className="text-14 font-semibold">Coming here</h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-14 text-primary/90">
          {item.coming.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-4 text-12 text-secondary">Built in module {item.module}.</p>
      </div>
    </section>
  );
}
