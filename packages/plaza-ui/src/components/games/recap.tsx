/** Something the person got wrong today, with what tells it apart. */
export type Missed = { title: string; was: string; lines: readonly string[] };

/** The end of a teaching game: what to keep in mind, then the misses with the reason. */
export function Recap({ remember, missed }: { remember: readonly string[]; missed: readonly Missed[] }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4" aria-label="What to remember">
      <h3 className="text-14 font-semibold">What to remember</h3>
      {remember.length > 0 && (
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-13">
          {remember.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {missed.length > 0 && (
        <>
          <h4 className="text-12 font-semibold tracking-wide text-secondary uppercase">You missed</h4>
          <ul className="flex flex-col gap-3">
            {missed.map((entry) => (
              <li key={entry.title} className="flex flex-col gap-0.5 text-13">
                <span className="font-semibold">{entry.title}</span>
                <span className="text-secondary">{entry.was}</span>
                {entry.lines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </li>
            ))}
          </ul>
          <p className="text-12 text-secondary">These come back for you on a later day until you get them right.</p>
        </>
      )}
    </section>
  );
}
