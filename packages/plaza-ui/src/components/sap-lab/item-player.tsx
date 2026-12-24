import type { SapAnswer, SapItemView, SapResult, SapRun } from "@plaza/contracts";
import { ArrowDown, ArrowUp, CircleCheck, CircleX } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { TableScroll } from "../ui/table-scroll";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Options } from "./options";
import { PracticeScreen } from "./practice-screen";
import { Decision, ProcessRun } from "./process-run";

type Props = {
  view: SapItemView;
  /** Set once the item was answered: the player then shows the result and no controls. */
  result: SapResult | null;
  pending: boolean;
  onSubmit: (answer: SapAnswer) => void;
  /** A process run: the decisions so far, and how to take the next one. */
  run?: SapRun | null;
  stepping?: boolean;
  stepFailed?: boolean;
  onStep?: (step: number, option: string) => void;
  /** Shown beside the result, such as "Next" or "Practice again". */
  after?: React.ReactNode;
};

const KIND_LABEL: Record<SapItemView["kind"], string> = {
  order: "Put in order",
  choice: "Choose",
  match: "Match",
  calc: "Calculate",
  detective: "Document detective",
  process: "Process run",
  spot: "Spot the error",
};

function Exhibits({ tables }: { tables: Extract<SapItemView, { kind: "choice" | "detective" }>["exhibits"] }) {
  return (
    <div className="flex flex-col gap-3">
      {tables.map((exhibit) => (
        <figure key={exhibit.title} className="min-w-0 rounded-lg bg-layer-2">
          <figcaption className="bg-layer-2/50 px-3 py-1.5 text-12 font-semibold text-secondary [overflow-wrap:anywhere]">
            {exhibit.title}
          </figcaption>
          <TableScroll label={exhibit.title}>
            <table className="w-full text-14">
              <thead className="text-left text-12 text-secondary">
                <tr>
                  {exhibit.columns.map((column) => (
                    <th key={column} scope="col" className="px-3 py-1.5 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {exhibit.rows.map((row, i) => (
                  <tr key={i} className="odd:bg-layer-transparent-hover">
                    {row.map((cell, j) => (
                      <td key={j} className="px-3 py-1.5 tabular-nums">
                        {cell || "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </figure>
      ))}
    </div>
  );
}

/**
 * Steps in a list. Mouse users drag a step; everyone can use the move up and down buttons, which
 * work from the keyboard. The list always holds every step, so any order is a complete answer.
 */
function OrderBoard({
  steps,
  order,
  onChange,
  disabled,
  correct,
}: {
  steps: Extract<SapItemView, { kind: "order" }>["steps"];
  order: string[];
  onChange: (order: string[]) => void;
  disabled: boolean;
  correct: string[] | null;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const byId = new Map(steps.map((step) => [step.id, step]));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id!);
    onChange(next);
    setAnnounce(`${byId.get(id!)!.label} moved to position ${to + 1} of ${order.length}`);
  };
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {order.map((id, index) => {
          const step = byId.get(id)!;
          const right = correct ? correct[index] === id : null;
          return (
            <li
              key={id}
              draggable={!disabled}
              onDragStart={() => setDragging(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragging !== null) move(dragging, index);
                setDragging(null);
              }}
              onDragEnd={() => setDragging(null)}
              className={cn(
                "flex items-center gap-3 rounded-lg bg-layer-transparent-hover p-3",
                !disabled && "cursor-grab",
                dragging === index && "opacity-50",
                right === true && "bg-success-subtle",
                right === false && "bg-danger-subtle",
              )}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-layer-transparent-active text-12 font-semibold tabular-nums">
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-medium">{step.label}</span>
                {step.hint && <span className="text-12 text-secondary">{step.hint}</span>}
              </span>
              {!disabled && (
                <span className="flex shrink-0 gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Move up: ${step.label}`}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Move down: ${step.label}`}
                    disabled={index === order.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

function MatchBoard({
  lefts,
  rights,
  picks,
  onChange,
  disabled,
  correct,
}: {
  lefts: { id: string; text: string }[];
  rights: { id: string; text: string }[];
  picks: Record<string, string>;
  onChange: (picks: Record<string, string>) => void;
  disabled: boolean;
  correct: Record<string, string> | null;
}) {
  const base = useId();
  const taken = new Set(Object.values(picks));
  return (
    <ul className="flex flex-col gap-2">
      {lefts.map((left) => {
        const right = correct ? correct[left.id] === picks[left.id] : null;
        return (
          <li
            key={left.id}
            className={cn(
              "grid gap-2 rounded-lg bg-layer-transparent-hover p-3 @xl/page:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @xl/page:items-center",
              right === true && "bg-success-subtle",
              right === false && "bg-danger-subtle",
            )}
          >
            <Label htmlFor={`${base}-${left.id}`} className="text-14 leading-normal">
              {left.text}
            </Label>
            <Select
              value={picks[left.id] ?? ""}
              disabled={disabled}
              onValueChange={(value) => onChange({ ...picks, [left.id]: value })}
            >
              <SelectTrigger id={`${base}-${left.id}`} size="sm" className="px-2">
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {rights.map((option) => (
                  <SelectItem
                    key={option.id}
                    value={option.id}
                    disabled={taken.has(option.id) && picks[left.id] !== option.id}
                  >
                    {option.text}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </li>
        );
      })}
    </ul>
  );
}

/** What the server revealed, in words, so a wrong answer shows the right one. */
function Reveal({ view, result }: { view: SapItemView; result: SapResult }) {
  const { reveal } = result;
  let body: React.ReactNode = null;
  if (reveal.kind === "order" && view.kind === "order") {
    const byId = new Map(view.steps.map((step) => [step.id, step.label]));
    body = (
      <ol className="list-decimal pl-5">
        {reveal.order.map((id) => (
          <li key={id}>{byId.get(id)}</li>
        ))}
      </ol>
    );
  } else if (reveal.kind === "match" && view.kind === "match") {
    const lefts = new Map(view.lefts.map((left) => [left.id, left.text]));
    const rights = new Map(view.rights.map((right) => [right.id, right.text]));
    body = (
      <ul className="flex flex-col gap-0.5">
        {reveal.pairs.map((pair) => (
          <li key={pair.left}>
            <span className="font-medium">{lefts.get(pair.left)}</span> goes with {rights.get(pair.right)}
          </li>
        ))}
      </ul>
    );
  } else if (reveal.kind === "calc") {
    body = (
      <p className="tabular-nums">
        {reveal.value.toLocaleString("en-US")} {reveal.unit}
      </p>
    );
  } else if (reveal.kind === "detective") {
    body = <p className="font-medium">{reveal.pick}</p>;
  } else if (reveal.kind === "choice" && view.kind === "choice") {
    body = <p>{view.options.find((option) => option.id === reveal.option)?.text}</p>;
  } else if (reveal.kind === "spot" && view.kind === "spot") {
    const { groups, table } = view.screen;
    const field = groups.flatMap((group) => group.fields).find((entry) => reveal.targets.includes(entry.id));
    const row = table?.rows.findIndex((cells) => cells.some((cell) => reveal.targets.includes(cell.id))) ?? -1;
    const column = table?.rows[row]?.findIndex((cell) => reveal.targets.includes(cell.id)) ?? -1;
    const where =
      field?.label ??
      (reveal.targets.length > 1 ? `Line ${row + 1} of the table` : `${table?.columns[column]}, line ${row + 1}`);
    body = (
      <p>
        <span className="font-medium">{where}:</span> {view.fixes.find((fix) => fix.id === reveal.fix)?.text}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-layer-2/50 p-3 text-14">
      <p className="text-12 font-semibold text-secondary">Right answer</p>
      {body}
    </div>
  );
}

/**
 * One SAP Lab item: its question, an answer control per kind, and after submission the verdict,
 * the right answer, the explanation and the source note. It holds the draft answer only; grading
 * and the answer itself come from the server.
 */
export function ItemPlayer({
  view,
  result,
  pending,
  onSubmit,
  after,
  run = null,
  stepping = false,
  stepFailed = false,
  onStep,
}: Props) {
  const name = useId();
  const answered = result !== null;
  const initialOrder = useMemo(() => (view.kind === "order" ? view.steps.map((step) => step.id) : []), [view]);
  const [order, setOrder] = useState(initialOrder);
  const [option, setOption] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [value, setValue] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [fix, setFix] = useState<string | null>(null);

  const reveal = result?.reveal;
  const answer: SapAnswer | null =
    view.kind === "order"
      ? { kind: "order", order }
      : view.kind === "choice"
        ? option
          ? { kind: "choice", option }
          : null
        : view.kind === "match"
          ? view.lefts.every((left) => picks[left.id])
            ? { kind: "match", pairs: view.lefts.map((left) => ({ left: left.id, right: picks[left.id]! })) }
            : null
          : view.kind === "calc"
            ? value.trim() !== "" && Number.isFinite(Number(value.replaceAll(",", "")))
              ? { kind: "calc", value: Number(value.replaceAll(",", "")) }
              : null
            : view.kind === "detective"
              ? pick
                ? { kind: "detective", pick }
                : null
              : view.kind === "spot" && target && fix
                ? { kind: "spot", target, fix }
                : null;

  return (
    <article className="flex flex-col gap-4 rounded-xl bg-layer-1 p-4 @xl/page:p-5">
      <header className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 text-12 text-secondary">
          <span className="rounded-full bg-layer-2 px-2 py-0.5 font-semibold">{KIND_LABEL[view.kind]}</span>
          <span>Level {view.level}</span>
          {view.needs_review && (
            <span className="rounded-full bg-warning-primary/10 px-2 py-0.5 font-semibold text-warning-primary">
              Unreviewed
            </span>
          )}
        </p>
        <h2 className="text-16 font-semibold">{view.title}</h2>
        {view.kind === "process" ? (
          <blockquote className="mt-1 rounded-lg rounded-tl-none bg-layer-2 p-3 text-14">
            <span className="block text-12 font-semibold text-secondary">{view.from}</span>
            {view.prompt}
          </blockquote>
        ) : (
          <p className="text-14">{view.prompt}</p>
        )}
      </header>

      {(view.kind === "choice" || view.kind === "detective") && view.exhibits.length > 0 && (
        <Exhibits tables={view.exhibits} />
      )}

      {view.kind === "order" && (
        <OrderBoard
          steps={view.steps}
          order={order}
          onChange={setOrder}
          disabled={answered}
          correct={reveal?.kind === "order" ? reveal.order : null}
        />
      )}
      {view.kind === "choice" && (
        <Options
          name={name}
          options={view.options}
          value={option}
          onChange={setOption}
          disabled={answered}
          mark={
            reveal?.kind === "choice"
              ? (id) => (id === reveal.option ? "right" : id === option ? "wrong" : null)
              : undefined
          }
        />
      )}
      {view.kind === "match" && (
        <MatchBoard
          lefts={view.lefts}
          rights={view.rights}
          picks={picks}
          onChange={setPicks}
          disabled={answered}
          correct={
            reveal?.kind === "match" ? Object.fromEntries(reveal.pairs.map((pair) => [pair.left, pair.right])) : null
          }
        />
      )}
      {view.kind === "calc" && (
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-1 gap-2 @xl/page:grid-cols-2">
            {view.givens.map((given) => (
              <div
                key={given.label}
                className="flex items-baseline justify-between gap-3 rounded-lg bg-layer-2 px-3 py-2 text-14"
              >
                <dt className="text-secondary">{given.label}</dt>
                <dd className="font-medium tabular-nums">
                  {given.value.toLocaleString("en-US")} {given.unit ?? ""}
                </dd>
              </div>
            ))}
          </dl>
          <Label className="flex-wrap gap-2 text-14 leading-normal font-regular">
            <span className="font-medium">{view.ask}</span>
            <Input
              inputMode="decimal"
              value={value}
              disabled={answered}
              onChange={(event) => setValue(event.target.value)}
              className="w-40 px-2 tabular-nums @xl/page:h-8"
            />
            <span className="text-secondary">{view.unit}</span>
          </Label>
        </div>
      )}
      {view.kind === "detective" && (
        <Options
          name={name}
          options={view.choices.map((choice) => ({ id: choice.code, text: choice.code, hint: choice.label }))}
          value={pick}
          onChange={setPick}
          disabled={answered}
          mark={
            reveal?.kind === "detective"
              ? (id) => (id === reveal.pick ? "right" : id === pick ? "wrong" : null)
              : undefined
          }
        />
      )}

      {view.kind === "process" && !result && (
        <ProcessRun
          view={view}
          run={run}
          busy={stepping || pending}
          error={stepFailed}
          onStep={(step, chosen) => onStep?.(step, chosen)}
          onFinish={(picks) => onSubmit({ kind: "process", picks })}
        />
      )}
      {view.kind === "spot" && (
        <div className="flex flex-col gap-3">
          {!answered && (
            <p className="text-13 text-secondary">
              {target ? "Pick the fix below, or tap another value." : "Tap the value that is wrong."}
            </p>
          )}
          <PracticeScreen
            screen={view.screen}
            picked={target}
            marks={reveal?.kind === "spot" ? { targets: reveal.targets, picked: target } : null}
            onPick={setTarget}
          />
          {(target || (answered && fix)) && (
            <div className="flex flex-col gap-2">
              <p className="text-14 font-medium">What should it be?</p>
              <Options
                name={name}
                options={view.fixes}
                value={fix}
                onChange={setFix}
                disabled={answered}
                mark={
                  reveal?.kind === "spot"
                    ? (id) => (id === reveal.fix ? "right" : id === fix ? "wrong" : null)
                    : undefined
                }
              />
            </div>
          )}
        </div>
      )}

      {result ? (
        <div className="flex flex-col gap-3" role="status">
          <p
            className={cn(
              "flex items-center gap-2 text-14 font-semibold",
              result.correct ? "text-success-primary" : "text-danger-primary",
            )}
          >
            {result.correct ? (
              <CircleCheck className="size-4" aria-hidden />
            ) : (
              <CircleX className="size-4" aria-hidden />
            )}
            {result.trace.length > 0
              ? `${result.trace.filter((entry) => entry.right).length} of ${result.trace.length} good decisions`
              : result.correct
                ? "Correct"
                : reveal?.kind === "spot" && target && reveal.targets.includes(target)
                  ? "Right place, wrong fix"
                  : reveal?.kind === "spot" && fix === reveal.fix
                    ? "Right fix, wrong place"
                    : "Not quite"}
          </p>
          {view.kind !== "process" && (!result.correct || (view.kind === "spot" && !fix)) && (
            <Reveal view={view} result={result} />
          )}
          <p className="text-14">{result.explanation}</p>
          {result.trace.map((entry, i) => (
            <Decision key={entry.ask} entry={entry} at={i + 1} />
          ))}
          <p className="text-12 text-secondary">
            Source: {result.source}
            {result.wiki && ` · Wiki: SAP Tutorial, ${result.wiki}`}
          </p>
          {after}
        </div>
      ) : view.kind === "process" ? null : (
        <div>
          <Button disabled={answer === null || pending} onClick={() => answer && onSubmit(answer)}>
            Check answer
          </Button>
        </div>
      )}
    </article>
  );
}
