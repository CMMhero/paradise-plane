import {
  PB_NOTE_MAX,
  PB_PAYMENT_INFO_MAX,
  PB_PLACE_MAX,
  PB_URL_MAX,
  type FeeSplit,
  type NotifyScope,
  type OrderDetail,
  type PersonRef,
} from "@plaza/contracts";
import { useId, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { fieldClass } from "../common/work-item-select";
import { pesanBarengErrorText } from "./api";
import { CutoffField } from "./cutoff-field";
import { addMinutesInput, fromJakartaInput } from "./jakarta";
import { groupDigits, parseRupiah } from "./money";
import { PayeePicker } from "./payee-picker";
import { useCreateOrder, useOrderAction } from "./use-pesan-bareng";
import * as api from "./api";

const textareaClass =
  "w-full rounded-lg border bg-surface-1 p-3 text-14 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50";
const radioLabel = "flex items-start gap-2 text-14";

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-14 font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-12 text-secondary">{hint}</p>}
    </div>
  );
}

type FormState = {
  place: string;
  menuUrl: string;
  note: string;
  cutoff: string;
  delivery: string;
  service: string;
  split: FeeSplit;
  scope: NotifyScope;
  payee: PersonRef | null;
  paymentInfo: string;
};

function initialState(order?: OrderDetail): FormState {
  return {
    place: order?.place_name ?? "",
    menuUrl: order?.menu_url ?? "",
    note: order?.note ?? "",
    cutoff: addMinutesInput(new Date(), 30),
    delivery: order && order.delivery_fee > 0 ? groupDigits(String(order.delivery_fee)) : "",
    service: order && order.service_fee > 0 ? groupDigits(String(order.service_fee)) : "",
    split: order?.fee_split ?? "equal",
    scope: "department",
    payee: order && order.payee.sub !== order.opener.sub ? order.payee : null,
    paymentInfo: order?.payment_info ?? "",
  };
}

/** Open an order (no `order`) or edit its details (`order`; the cutoff has its own dialog). */
export function OrderDialog({ order, onClose }: { order?: OrderDetail; onClose: () => void }) {
  const id = useId();
  const navigate = useNavigate();
  const { href } = usePlazaLocation();
  const create = useCreateOrder();
  const patch = useOrderAction(order?.id ?? "", (input: Parameters<typeof api.patchOrder>[1]) =>
    api.patchOrder(order!.id, input),
  );
  const [form, setForm] = useState(() => initialState(order));
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const cutoffIso = fromJakartaInput(form.cutoff);
  const pending = create.isPending || patch.isPending;
  const canSave = form.place.trim() !== "" && (order !== undefined || cutoffIso !== null) && !pending;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError(null);
    const shared = {
      place_name: form.place.trim(),
      menu_url: form.menuUrl.trim() === "" ? null : form.menuUrl.trim(),
      note: form.note,
      delivery_fee: parseRupiah(form.delivery),
      service_fee: parseRupiah(form.service),
      fee_split: form.split,
      payee_sub: form.payee?.sub ?? null,
      payment_info: form.paymentInfo,
    };
    try {
      if (order) {
        await patch.mutateAsync(shared);
        onClose();
      } else {
        const created = await create.mutateAsync({ ...shared, cutoff_at: cutoffIso!, notify_scope: form.scope });
        onClose();
        void navigate(href(`/pesan-bareng/${created.id}`));
      }
    } catch (failure) {
      setError(pesanBarengErrorText(failure instanceof ApiError ? failure.code : null));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{order ? "Edit order details" : "Open an order"}</DialogTitle>
          <DialogDescription>
            {order
              ? "Changes show to everyone right away. Use Extend to move the cutoff."
              : "Pick a place and a cutoff. Colleagues add their items until then."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3">
          <Field label="Place" htmlFor={`${id}-place`}>
            <input
              id={`${id}-place`}
              value={form.place}
              maxLength={PB_PLACE_MAX}
              required
              autoComplete="off"
              onChange={(event) => set("place", event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Menu link (optional)" htmlFor={`${id}-menu`}>
            <input
              id={`${id}-menu`}
              type="url"
              value={form.menuUrl}
              maxLength={PB_URL_MAX}
              placeholder="https://"
              onChange={(event) => set("menuUrl", event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field
            label="Note (optional)"
            htmlFor={`${id}-note`}
            hint="For example: pickup at 12:00, or delivered to the lobby."
          >
            <textarea
              id={`${id}-note`}
              value={form.note}
              rows={2}
              maxLength={PB_NOTE_MAX}
              onChange={(event) => set("note", event.target.value)}
              className={textareaClass}
            />
          </Field>
          {!order && <CutoffField value={form.cutoff} onChange={(v) => set("cutoff", v)} getBase={() => new Date()} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Delivery fee (Rp)" htmlFor={`${id}-delivery`}>
              <input
                id={`${id}-delivery`}
                inputMode="numeric"
                value={form.delivery}
                placeholder="0"
                autoComplete="off"
                onChange={(event) => set("delivery", groupDigits(event.target.value))}
                className={fieldClass}
              />
            </Field>
            <Field label="Service fee (Rp)" htmlFor={`${id}-service`}>
              <input
                id={`${id}-service`}
                inputMode="numeric"
                value={form.service}
                placeholder="0"
                autoComplete="off"
                onChange={(event) => set("service", groupDigits(event.target.value))}
                className={fieldClass}
              />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-14 font-medium">Split the fees</legend>
            <label className={radioLabel}>
              <input
                type="radio"
                name={`${id}-split`}
                checked={form.split === "equal"}
                onChange={() => set("split", "equal")}
              />
              Equally per person
            </label>
            <label className={radioLabel}>
              <input
                type="radio"
                name={`${id}-split`}
                checked={form.split === "proportional"}
                onChange={() => set("split", "proportional")}
              />
              In proportion to each person's subtotal
            </label>
          </fieldset>
          {!order && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-14 font-medium">Tell</legend>
              <label className={radioLabel}>
                <input
                  type="radio"
                  name={`${id}-scope`}
                  checked={form.scope === "department"}
                  onChange={() => set("scope", "department")}
                />
                My department
              </label>
              <label className={radioLabel}>
                <input
                  type="radio"
                  name={`${id}-scope`}
                  checked={form.scope === "everyone"}
                  onChange={() => set("scope", "everyone")}
                />
                Everyone
              </label>
            </fieldset>
          )}
          <PayeePicker value={form.payee} onChange={(payee) => set("payee", payee)} />
          <Field
            label="Payment info (optional)"
            htmlFor={`${id}-pay`}
            hint="Bank account, e-wallet number. Shown only to people who joined the order."
          >
            <textarea
              id={`${id}-pay`}
              value={form.paymentInfo}
              rows={2}
              maxLength={PB_PAYMENT_INFO_MAX}
              onChange={(event) => set("paymentInfo", event.target.value)}
              className={textareaClass}
            />
          </Field>
          <p className="min-h-5 text-14 text-danger-primary" role="alert">
            {error ??
              (!order && form.cutoff !== "" && cutoffIso === null ? "Enter a valid cutoff date and time." : null)}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              {order ? "Save" : "Open order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
