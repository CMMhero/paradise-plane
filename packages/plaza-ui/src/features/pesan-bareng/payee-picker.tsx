import type { PersonRef } from "@plaza/contracts";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../common/work-item-select";
import { usePeople } from "./use-pesan-bareng";

/** Who collects the money. `null` is the person opening the order. Search finds active members. */
export function PayeePicker({
  value,
  onChange,
}: {
  value: PersonRef | null;
  onChange: (payee: PersonRef | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const people = usePeople(query);

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-14 font-medium">Who gets paid</legend>
      <p className="text-14" aria-live="polite">
        {value ? (
          <>
            <strong>{value.name}</strong>{" "}
            <Button type="button" variant="link" size="xs" onClick={() => onChange(null)}>
              Use me instead
            </Button>
          </>
        ) : (
          "Me"
        )}
      </p>
      <label htmlFor={`${id}-search`} className="text-12 text-secondary">
        Pick someone else (search by name)
      </label>
      <input
        id={`${id}-search`}
        type="search"
        value={query}
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
        className={fieldClass}
      />
      {query.trim() !== "" && (
        <ul
          className="flex max-h-40 flex-col overflow-y-auto rounded-lg border"
          aria-label="People matching your search"
        >
          {people.isError ? (
            <li className="px-3 py-2 text-14 text-secondary">Search is not available right now.</li>
          ) : !people.data ? (
            <li className="px-3 py-2 text-14 text-secondary">Searching…</li>
          ) : people.data.length === 0 ? (
            <li className="px-3 py-2 text-14 text-secondary">Nobody matches.</li>
          ) : (
            people.data.map((person) => (
              <li key={person.sub}>
                <button
                  type="button"
                  aria-pressed={value?.sub === person.sub}
                  onClick={() => {
                    onChange(person);
                    setQuery("");
                  }}
                  className="w-full px-3 py-2 text-left text-14 hover:bg-layer-2 focus-visible:bg-layer-2 focus-visible:outline-none aria-pressed:font-semibold"
                >
                  {person.name}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </fieldset>
  );
}
