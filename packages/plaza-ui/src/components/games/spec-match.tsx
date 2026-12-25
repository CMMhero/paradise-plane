import {
  CLUE_PHRASES,
  ITEMS,
  MATERIALS,
  RATINGS,
  SPEC_FIELDS,
  optionsFor,
  valueLabel,
  type SpecField,
  type SpecFieldMark,
  type SpecGuess,
  type SpecMarks,
  type SpecMatchToday,
} from "@plaza/contracts";
import { ArrowDown, ArrowUp, Lock } from "lucide-react";
import { cn } from "../../lib/utils";
import { Label } from "../ui/label";
import { FoldSection } from "../ui/fold-section";
import { TableScroll } from "../ui/table-scroll";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import "./minigames.css";

export const FIELD_NAME: Record<SpecField, string> = {
  item: "Item",
  size: "Size",
  rating: "Rating",
  material: "Material",
  end: "End",
};

const MARK_STYLE: Record<SpecFieldMark["mark"], string> = {
  match: "bg-success-primary text-white",
  close: "bg-warning-primary text-primary",
  wrong: "bg-layer-2 text-secondary",
};
const MARK_GLYPH: Record<SpecFieldMark["mark"], string> = { match: "✓", close: "≈", wrong: "✕" };
const MARK_WORD: Record<SpecFieldMark["mark"], string> = { match: "right", close: "close", wrong: "wrong" };

export function ClueCard({ today }: { today: SpecMatchToday }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl bg-layer-1 p-4" aria-label="Customer enquiry">
      <h2 className="text-12 font-semibold tracking-wide text-secondary uppercase">Customer enquiry</h2>
      <ol className="flex flex-col gap-1.5">
        {today.clues.map((clue) => (
          <li key={clue.field} className="pz-pop flex gap-2 text-14 leading-snug">
            <span className="w-16 shrink-0 pt-0.5 text-12 text-secondary">{FIELD_NAME[clue.field]}</span>
            <span>{clue.text}</span>
          </li>
        ))}
        {Array.from({ length: today.hidden_clues }, (_, i) => (
          <li key={`hidden-${i}`} className="flex items-center gap-2 text-13 text-tertiary">
            <span className="w-16 shrink-0" />
            <Lock className="size-3.5" aria-hidden />
            Unlocks after guess {today.guesses.length + i + 1}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every phrase the card can use and what it means, so the card can be read without prior knowledge. */
export function ClueKey() {
  const forms = ["forged", "cast", "wrought", "pipe"] as const;
  const formName = {
    forged: "Flanges, small forged fittings",
    cast: "Valve bodies",
    wrought: "Butt-weld fittings",
    pipe: "Pipe",
  };
  const gradeOf = (family: string, form: string) =>
    Object.values(MATERIALS).find((m) => m.family === family && m.form === form)!.label;
  return (
    <FoldSection heading="How to read the card">
      {() => (
        <div className="flex flex-col gap-4 text-13">
          <KeyTable
            title="The job"
            rows={(Object.keys(ITEMS) as (keyof typeof ITEMS)[]).map((item) => [
              CLUE_PHRASES.item[item],
              ITEMS[item].label,
            ])}
          />
          <KeyTable
            title="Pressure duty (flanges and valves)"
            rows={(["cl150", "cl300", "cl600", "cl900", "cl1500", "cl2500"] as const).map((r) => [
              CLUE_PHRASES.rating[r],
              RATINGS[r].label,
            ])}
          />
          <KeyTable
            title="Small-bore forged fittings (up to NPS 1-1/2)"
            rows={(["cl3000", "cl6000"] as const).map((r) => [CLUE_PHRASES.rating[r], RATINGS[r].label])}
          />
          <KeyTable
            title="Wall (pipe and butt-weld fittings, NPS 2 and up for fittings)"
            rows={[
              ["Light wall", "SCH 10S (stainless)"],
              ["Medium wall", "SCH 40, or SCH 40S for stainless"],
              ["Heavy wall", "SCH 80, or SCH 80S for stainless"],
              ["Very heavy wall", "SCH 160"],
            ]}
          />
          <div className="flex flex-col gap-1.5">
            <h3 className="font-semibold">Steel, by what the part is</h3>
            <TableScroll label="Steel, by what the part is">
              <table className="w-full min-w-[20rem] text-left text-12">
                <thead className="text-secondary">
                  <tr>
                    <th className="py-1 pr-2 font-medium">Steel</th>
                    {forms.map((form) => (
                      <th key={form} className="py-1 pr-2 font-medium">
                        {formName[form]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(CLUE_PHRASES.family) as (keyof typeof CLUE_PHRASES.family)[]).map((family) => (
                    <tr key={family}>
                      <td className="py-1 pr-2">{CLUE_PHRASES.family[family]}</td>
                      {forms.map((form) => (
                        <td key={form} className="py-1 pr-2 font-medium tabular-nums">
                          {gradeOf(family, form)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </div>
          <KeyTable
            title="The joint"
            rows={(Object.keys(CLUE_PHRASES.end) as (keyof typeof CLUE_PHRASES.end)[]).map((end) => [
              CLUE_PHRASES.end[end],
              valueLabel("end", end),
            ])}
          />
          <p className="text-12 text-secondary">
            Feedback: ✓ right. ≈ close: same family of item, the next size, the same kind of rating (the arrow says
            which way), the same steel in another form, or the same kind of joint. ✕ wrong. Arrows on size and rating
            point to the answer.
          </p>
        </div>
      )}
    </FoldSection>
  );
}

function KeyTable({ title, rows }: { title: string; rows: readonly (readonly [string, string])[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-semibold">{title}</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
        {rows.map(([phrase, value]) => (
          <div key={phrase} className="contents">
            <dt className="text-secondary">{phrase}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

type BuilderProps = {
  draft: Partial<SpecGuess>;
  disabled: boolean;
  onChange: (draft: Partial<SpecGuess>) => void;
};

/**
 * One native select per field, in order. Each offers only values some valid spec has given the
 * fields above it; changing a field clears any later field it made impossible.
 */
export function GuessBuilder({ draft, disabled, onChange }: BuilderProps) {
  const before = (index: number): Partial<SpecGuess> =>
    Object.fromEntries(SPEC_FIELDS.slice(0, index).map((field) => [field, draft[field]]));

  function choose(index: number, value: string) {
    const next: Partial<SpecGuess> = { ...draft, [SPEC_FIELDS[index]!]: value || undefined };
    for (let j = index + 1; j < SPEC_FIELDS.length; j++) {
      const field = SPEC_FIELDS[j]!;
      const prior = Object.fromEntries(SPEC_FIELDS.slice(0, j).map((f) => [f, next[f]])) as Partial<SpecGuess>;
      const current = next[field];
      if (current !== undefined && !(optionsFor(field, prior) as string[]).includes(current)) delete next[field];
    }
    onChange(next);
  }

  return (
    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      {SPEC_FIELDS.map((field, index) => {
        const ready = SPEC_FIELDS.slice(0, index).every((f) => draft[f] !== undefined);
        const options = ready ? optionsFor(field, before(index)) : [];
        const id = `spec-${field}`;
        return (
          <div key={field} className={cn("flex flex-col gap-1", field === "item" && "min-[420px]:col-span-2")}>
            <Label htmlFor={id} className="text-12 text-secondary">
              {FIELD_NAME[field]}
            </Label>
            <Select
              value={draft[field] ?? ""}
              disabled={disabled || !ready}
              onValueChange={(value) => choose(index, value)}
            >
              <SelectTrigger id={id} className="h-11 sm:h-11">
                <SelectValue
                  placeholder={ready ? `Choose ${FIELD_NAME[field].toLowerCase()}` : "Pick the field above first"}
                />
              </SelectTrigger>
              <SelectContent>
                {options.map((value) => (
                  <SelectItem key={value} value={value}>
                    {valueLabel(field, value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
    </div>
  );
}

function MarkCell({ field, value, mark }: { field: SpecField; value: string; mark: SpecFieldMark }) {
  const Arrow = mark.dir === "up" ? ArrowUp : mark.dir === "down" ? ArrowDown : null;
  const hint = mark.dir ? `, answer is ${mark.dir === "up" ? "higher" : "lower"}` : "";
  return (
    <li
      className={cn(
        "pz-pop flex min-w-0 items-center gap-1 rounded-md px-2 py-1.5 text-12 font-medium",
        MARK_STYLE[mark.mark],
      )}
      aria-label={`${FIELD_NAME[field]} ${valueLabel(field, value)}: ${MARK_WORD[mark.mark]}${hint}`}
    >
      <span aria-hidden className="font-bold">
        {MARK_GLYPH[mark.mark]}
      </span>
      <span className="truncate" aria-hidden>
        {valueLabel(field, value)}
      </span>
      {Arrow && <Arrow className="size-3.5 shrink-0" aria-hidden />}
    </li>
  );
}

export function GuessRows({ guesses }: { guesses: readonly { spec: SpecGuess; marks: SpecMarks }[] }) {
  if (guesses.length === 0) return null;
  return (
    <ol className="flex flex-col gap-2" aria-label="Your guesses">
      {guesses.map((guess, i) => (
        <li key={i} className="flex flex-col gap-1">
          <span className="text-12 text-secondary">Guess {i + 1}</span>
          <ul className="flex flex-wrap gap-1">
            {SPEC_FIELDS.map((field) => (
              <MarkCell key={field} field={field} value={guess.spec[field]} mark={guess.marks[field]} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export const specSummary = (spec: SpecGuess) =>
  `${ITEMS[spec.item].label}, ${valueLabel("size", spec.size)}, ${RATINGS[spec.rating].label}, ${MATERIALS[spec.material].label}, ${valueLabel("end", spec.end)}`;

export function AnswerCard({ spec }: { spec: SpecGuess }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-xl bg-success-subtle p-4" aria-label="The answer">
      <h2 className="text-12 font-semibold tracking-wide text-secondary uppercase">The item</h2>
      <p className="text-16 font-semibold">
        {ITEMS[spec.item].label}, {valueLabel("size", spec.size)}, {RATINGS[spec.rating].label}
      </p>
      <p className="text-13">
        {MATERIALS[spec.material].spec} · {valueLabel("end", spec.end)}
      </p>
    </section>
  );
}
