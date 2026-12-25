import type { SpecField, SpecInquiry, SpecOption, SpecPiece, SpecSame } from "@plaza/contracts";
import { Check, CircleCheck, CircleX, Lightbulb, X } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { cardThumbUrl } from "../cards/card-art";
import { Button } from "../ui/button";
import "./kata-pipa.css";
import "./minigames.css";
import "./spec-match.css";

const ASK: Record<SpecField, string> = {
  item: "What do they want?",
  size: "Which size?",
  material: "Which material?",
  rating: "Which class or wall?",
  end: "Which end?",
};
const SLOT: Record<SpecField, string> = {
  item: "Item",
  size: "Size",
  material: "Material",
  rating: "Class or wall",
  end: "End",
};
export const openPiece = (inquiry: SpecInquiry) => inquiry.pieces.find((piece) => piece.value === null) ?? null;
const optionOf = (piece: SpecPiece): SpecOption | undefined =>
  piece.options.find((option) => option.value === piece.value);

/** The message as it came in. What may be pointed at is lit for the piece asked now, and underlined once it is found. */
function Message({ inquiry }: { inquiry: SpecInquiry }) {
  const open = openPiece(inquiry)?.field;
  const found = new Set(inquiry.pieces.filter((piece) => piece.value !== null).map((piece) => piece.field));
  return (
    <blockquote className="pz-spec-say bg-layer-1 px-4 py-3 text-16 leading-relaxed font-medium" aria-label="Inquiry">
      {inquiry.text.map(({ t, fields }, i) =>
        fields.length === 0 ? (
          <span key={i}>{t}</span>
        ) : (
          <span
            key={i}
            className="pz-spec-bit"
            data-on={(open && fields.includes(open)) || undefined}
            data-done={fields.every((field) => found.has(field)) || undefined}
          >
            {t}
          </span>
        ),
      )}
    </blockquote>
  );
}

/** Our own item line, piece by piece. */
function Line({ inquiry, latest }: { inquiry: SpecInquiry; latest: SpecField | null }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-12 font-semibold text-secondary">Our line</h3>
      <ul className="flex flex-wrap gap-1.5" aria-label="Our line">
        {inquiry.fields.map((field) => {
          const piece = inquiry.pieces.find((one) => one.field === field);
          const right = piece && optionOf(piece);
          return (
            <li
              key={field}
              className={cn(
                "pz-spec-slot rounded-lg px-2.5 py-1.5 text-13 font-semibold",
                right
                  ? piece.tried.length > 0
                    ? "bg-warning-subtle text-primary"
                    : "bg-success-subtle text-primary"
                  : "border border-dashed border-strong/50 text-secondary",
              )}
              data-new={(right && field === latest) || undefined}
            >
              {right ? right.label : SLOT[field]}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The line under the message that says why, after a wrong choice and after the right one. */
function Tell({ text, good }: { text: string; good: boolean }) {
  const Icon = good ? CircleCheck : Lightbulb;
  return (
    <p
      className={cn(
        "pz-spec-in flex items-start gap-2 rounded-lg px-3 py-2 text-13",
        good ? "bg-success-subtle" : "bg-warning-subtle",
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", good ? "text-success-primary" : "text-warning-primary")}
        aria-hidden
      />
      <span>{text}</span>
    </p>
  );
}

function Tiles({
  piece,
  sending,
  onPick,
}: {
  piece: SpecPiece;
  sending: string | null;
  onPick: (value: string) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2" aria-label={ASK[piece.field]}>
      {piece.options.map(({ value, label, note, art }, i) => {
        const wrong = piece.tried.includes(value);
        return (
          <li key={value} className="pz-spec-in min-w-0" style={{ "--i": i } as CSSProperties}>
            <Button
              type="button"
              variant="ghost"
              aria-disabled={wrong || sending !== null || undefined}
              aria-label={`${label}${note ? `, ${note}` : ""}${wrong ? ", not this one" : ""}`}
              onClick={() => !wrong && sending === null && onPick(value)}
              className={cn(
                "pz-spec-tile relative h-full min-h-16 w-full flex-col justify-center gap-0.5 rounded-xl bg-layer-2 px-2 py-2.5 text-center whitespace-normal text-primary hover:bg-layer-2-hover",
                wrong && "pz-shake cursor-default bg-layer-1 opacity-50 hover:bg-layer-1",
                sending === value && "pz-sent ring-2 ring-accent-strong",
              )}
            >
              {art && (
                <img
                  src={cardThumbUrl(art)}
                  alt=""
                  width={112}
                  height={80}
                  decoding="async"
                  draggable={false}
                  className="h-16 w-auto object-contain @xl/page:h-20"
                />
              )}
              <span className="text-14 leading-tight font-semibold">{label}</span>
              {note && <span className="text-12 leading-tight font-regular text-secondary">{note}</span>}
              <kbd className="absolute top-1.5 left-2 text-11 font-medium text-tertiary pointer-coarse:hidden">
                {i + 1}
              </kbd>
              {wrong && <X className="absolute top-1.5 right-1.5 size-4 text-danger-primary" aria-hidden />}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** One inquiry on the desk: the message, our line, and the choices for the piece that is next. */
export function InquiryDesk({
  inquiry,
  sending,
  onPick,
  next,
}: {
  inquiry: SpecInquiry;
  sending: string | null;
  onPick: (field: SpecField, value: string) => void;
  /** What comes after this one, once it is done. */
  next: { label: string; go: () => void };
}) {
  const open = openPiece(inquiry);
  const found = inquiry.pieces.filter((piece) => piece.value !== null).at(-1) ?? null;
  const wrong = open !== null && open.tried.length > 0;
  return (
    <div className="flex flex-col gap-4">
      <Message inquiry={inquiry} />
      <Line inquiry={inquiry} latest={found?.field ?? null} />
      <div aria-live="polite" className="empty:hidden">
        {wrong ? (
          <Tell key={`${open.field}${open.tried.length}`} text={open.tell!} good={false} />
        ) : (
          found?.tell && <Tell key={found.field} text={found.tell} good />
        )}
      </div>
      {open ? (
        <section className="flex flex-col gap-2" key={open.field}>
          <h3 className="text-16 font-semibold">{ASK[open.field]}</h3>
          <Tiles piece={open} sending={sending} onPick={(value) => onPick(open.field, value)} />
        </section>
      ) : (
        <div className="pz-spec-in flex flex-col items-start gap-3 rounded-xl bg-success-subtle p-4">
          <p className="flex items-start gap-2 text-14 font-semibold">
            <Check className="mt-0.5 size-4 shrink-0 text-success-primary" aria-hidden />
            {inquiry.line}
          </p>
          <Button className="min-h-10" onClick={next.go} autoFocus>
            {next.label}
          </Button>
        </div>
      )}
    </div>
  );
}

function SameCard({ question }: { question: SpecSame }) {
  const Icon = question.right ? CircleCheck : CircleX;
  return (
    <li className="pz-spec-in flex items-start gap-2 rounded-lg bg-layer-1 px-3 py-2 text-13">
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", question.right ? "text-success-primary" : "text-danger-primary")}
        aria-label={question.right ? "Right" : "Missed"}
      />
      <span className="flex min-w-0 flex-col">
        <b className="font-semibold">
          {question.a} {question.right === question.answer ? "=" : "≠"} {question.b}
        </b>
        <span className="text-secondary">{question.tell}</span>
      </span>
    </li>
  );
}

/** The bonus round: two ways to write something, and whether they are the same. */
export function SameThing({
  questions,
  total,
  sending,
  onAnswer,
}: {
  questions: readonly SpecSame[];
  total: number;
  sending: boolean;
  onAnswer: (same: boolean) => void;
}) {
  const open = questions.find((question) => question.answer === null);
  const answered = questions.filter((question) => question.answer !== null);
  return (
    <section className="flex flex-col gap-3" aria-label="Same thing?">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-16 font-semibold">Bonus: same thing?</h2>
        <p className="text-13 text-secondary">
          Question {Math.min(answered.length + 1, total)} of {total}. All right takes one slip back.
        </p>
      </div>
      {answered.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {answered.map((question) => (
            <SameCard key={`${question.a}|${question.b}`} question={question} />
          ))}
        </ul>
      )}
      {open && (
        <div key={`${open.a}|${open.b}`} className="pz-spec-in flex flex-col gap-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <b className="rounded-xl bg-layer-2 px-2 py-5 text-16 font-semibold">{open.a}</b>
            <span className="text-18 font-semibold text-secondary" aria-label="the same as">
              ?
            </span>
            <b className="rounded-xl bg-layer-2 px-2 py-5 text-16 font-semibold">{open.b}</b>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[true, false].map((same) => (
              <Button
                key={String(same)}
                variant="outline"
                className="min-h-12 rounded-xl text-14"
                aria-disabled={sending || undefined}
                onClick={() => !sending && onAnswer(same)}
              >
                {same ? "Same thing" : "Not the same"}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Every inquiry of the day with our line for it, to look back at. */
export function InquiryReview({ inquiries }: { inquiries: readonly SpecInquiry[] }) {
  return (
    <ol className="flex flex-col gap-2" aria-label="Today's inquiries">
      {inquiries.map((inquiry, i) => {
        const missed = inquiry.pieces.filter((piece) => piece.tried.length > 0);
        return (
          <li key={i} className="flex flex-col gap-1 rounded-xl bg-layer-1 p-4 text-13">
            <span className="text-secondary">{inquiry.text.map(({ t }) => t).join("")}</span>
            <b className="text-14 font-semibold">{inquiry.line}</b>
            {missed.map((piece) => (
              <span key={piece.field} className="flex items-start gap-1.5">
                <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warning-primary" aria-hidden />
                {piece.tell}
              </span>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
