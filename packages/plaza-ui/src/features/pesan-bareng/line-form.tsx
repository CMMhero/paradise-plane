import {
  PB_ITEM_MAX,
  PB_LINE_NOTE_MAX,
  PB_QTY_MAX,
  formatRupiah,
  type LineInput,
  type OrderLine,
} from "@plaza/contracts";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../common/work-item-select";
import { digitsOnly, groupDigits, parseRupiah } from "./money";

export type LineDraft = { item: string; qty: string; price: string; note: string };

export const emptyDraft: LineDraft = { item: "", qty: "1", price: "", note: "" };
export const draftOf = (line: OrderLine): LineDraft => ({
  item: line.item_name,
  qty: String(line.qty),
  price: groupDigits(String(line.unit_price)),
  note: line.note ?? "",
});

/** The draft as the API takes it, or null while name or quantity is missing. */
export function lineInputOf(draft: LineDraft): LineInput | null {
  const qty = Number.parseInt(digitsOnly(draft.qty), 10);
  if (draft.item.trim() === "" || !Number.isInteger(qty) || qty < 1 || qty > PB_QTY_MAX) return null;
  return { item_name: draft.item.trim(), qty, unit_price: parseRupiah(draft.price), note: draft.note };
}

/** Item, quantity, unit price and note. Used inline to add an item and in a dialog to edit one. */
export function LineForm({
  initial = emptyDraft,
  submitLabel,
  disabled,
  onSubmit,
  onCancel,
  error,
}: {
  initial?: LineDraft;
  submitLabel: string;
  disabled?: boolean;
  onSubmit: (input: LineInput) => Promise<void>;
  onCancel?: () => void;
  error?: string | null;
}) {
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const input = lineInputOf(draft);
  const set = (key: keyof LineDraft, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input || disabled) return;
    await onSubmit(input);
    if (!onCancel) setDraft(emptyDraft);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_5rem_9rem]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-item`} className="text-14 font-medium">
            Item
          </label>
          <input
            id={`${id}-item`}
            value={draft.item}
            maxLength={PB_ITEM_MAX}
            autoComplete="off"
            onChange={(event) => set("item", event.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-qty`} className="text-14 font-medium">
            Qty
          </label>
          <input
            id={`${id}-qty`}
            inputMode="numeric"
            value={draft.qty}
            autoComplete="off"
            onChange={(event) => set("qty", digitsOnly(event.target.value).slice(0, 2))}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-price`} className="text-14 font-medium">
            Unit price (Rp)
          </label>
          <input
            id={`${id}-price`}
            inputMode="numeric"
            value={draft.price}
            placeholder="0"
            autoComplete="off"
            onChange={(event) => set("price", groupDigits(event.target.value))}
            className={fieldClass}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-note`} className="text-14 font-medium">
          Note (optional)
        </label>
        <input
          id={`${id}-note`}
          value={draft.note}
          maxLength={PB_LINE_NOTE_MAX}
          autoComplete="off"
          placeholder="Less sugar, no ice"
          onChange={(event) => set("note", event.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!input || disabled}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {input && (
          <span className="text-14 text-secondary">Line total {formatRupiah(input.qty * input.unit_price)}</span>
        )}
      </div>
      <p className="min-h-5 text-14 text-danger-primary" role="alert">
        {error}
      </p>
    </form>
  );
}
