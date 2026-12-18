import { initialsOf, type RadioPerson } from "@plaza/contracts";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";

/** Who is tuned in right now. */
export function ListenersList({ listeners, you }: { listeners: RadioPerson[]; you: string }) {
  return (
    <section aria-labelledby="listeners-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <h2 id="listeners-heading" className="text-16 font-semibold">
        Listening ({listeners.length})
      </h2>
      {listeners.length === 0 ? (
        <p className="text-14 text-secondary">Nobody is listening yet.</p>
      ) : (
        <ul
          tabIndex={0}
          aria-labelledby="listeners-heading"
          className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        >
          {listeners.map((person) => (
            <li key={person.sub} className="flex items-center gap-3">
              <Avatar size="sm">
                {person.avatar_url && <AvatarImage src={person.avatar_url} alt="" />}
                <AvatarFallback>{initialsOf(person.name)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1 truncate text-14 font-medium">
                {person.name}
                {person.sub === you && <span className="font-regular text-secondary"> (you)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
