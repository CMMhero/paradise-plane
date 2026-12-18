import { z } from "zod";

/**
 * Pesan Bareng (module M6): group food and drink orders. Every amount is a whole-rupiah integer
 * (IDR has no useful fraction), never a float. Times are ISO strings; the office is Asia/Jakarta.
 */

export const PB_PLACE_MAX = 120;
export const PB_NOTE_MAX = 300;
export const PB_PAYMENT_INFO_MAX = 500;
export const PB_URL_MAX = 2000;
export const PB_ITEM_MAX = 100;
export const PB_LINE_NOTE_MAX = 100;
export const PB_QTY_MAX = 99;
export const PB_PRICE_MAX = 5_000_000;
export const PB_FEE_MAX = 10_000_000;
export const PB_LINES_PER_PERSON = 30;
export const PB_LINES_PER_ORDER = 400;
/** How far ahead a cutoff may be set. */
export const PB_CUTOFF_MAX_DAYS = 14;

export const FeeSplit = z.enum(["equal", "proportional"]);
export type FeeSplit = z.infer<typeof FeeSplit>;

/** Who hears about a new order: the opener's department (division when they have none) or every active member. */
export const NotifyScope = z.enum(["department", "everyone"]);
export type NotifyScope = z.infer<typeof NotifyScope>;

/** `open` takes lines. `closed` is final for the lines and starts payments. A cutoff in the past counts as closed even before the sweep marks it. */
export const OrderStatus = z.enum(["open", "closed", "cancelled"]);
export type OrderStatus = z.infer<typeof OrderStatus>;

const rupiah = (max: number) => z.number().int().min(0).max(max);
const httpUrl = z
  .string()
  .trim()
  .max(PB_URL_MAX)
  .refine((value) => {
    // `new URL` silently drops tabs and newlines, so they must be refused before it runs.
    if (/[\s\p{Cc}]/u.test(value)) return false;
    try {
      const url = new URL(value);
      return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "must be a single-line http or https link without credentials");
/** Collapses runs of whitespace, newlines included, to single spaces: for fields that must stay on one line in the export. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const lineText = (max: number) => z.string().transform(oneLine).pipe(z.string().min(1).max(max));
const nullableLineText = (max: number) =>
  z
    .string()
    .transform(oneLine)
    .pipe(z.string().max(max))
    .transform((value) => (value === "" ? null : value))
    .nullable();

/** Multi-line text that may be absent: an empty string and null both mean "none". */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

/** `POST /api/pesan-bareng`. The opener is the signed-in person; `payee_sub` defaults to them. */
export const OrderInput = z.object({
  place_name: lineText(PB_PLACE_MAX),
  menu_url: httpUrl.nullable().default(null),
  note: nullableLineText(PB_NOTE_MAX).default(null),
  cutoff_at: z.iso.datetime({ offset: true }),
  delivery_fee: rupiah(PB_FEE_MAX).default(0),
  service_fee: rupiah(PB_FEE_MAX).default(0),
  fee_split: FeeSplit.default("equal"),
  payee_sub: z.string().min(1).nullable().default(null),
  payment_info: nullableText(PB_PAYMENT_INFO_MAX).default(null),
  notify_scope: NotifyScope.default("department"),
});
export type OrderInput = z.input<typeof OrderInput>;
export type OrderInputParsed = z.output<typeof OrderInput>;

/** `PATCH /api/pesan-bareng/:id` (opener, while open). `cutoff_at` can only move later: use reopen after a close. */
export const OrderPatch = z
  .object({
    place_name: lineText(PB_PLACE_MAX),
    menu_url: httpUrl.nullable(),
    note: nullableLineText(PB_NOTE_MAX),
    cutoff_at: z.iso.datetime({ offset: true }),
    delivery_fee: rupiah(PB_FEE_MAX),
    service_fee: rupiah(PB_FEE_MAX),
    fee_split: FeeSplit,
    payee_sub: z.string().min(1).nullable(),
    payment_info: nullableText(PB_PAYMENT_INFO_MAX),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "nothing to change");
export type OrderPatch = z.input<typeof OrderPatch>;
export type OrderPatchParsed = z.output<typeof OrderPatch>;

/** `POST /api/pesan-bareng/:id/reopen`: a closed order needs a new cutoff in the future. */
export const ReopenInput = z.object({ cutoff_at: z.iso.datetime({ offset: true }) });
export type ReopenInput = z.input<typeof ReopenInput>;

/** `POST /api/pesan-bareng/:id/lines` and `PUT .../lines/:lineId`. */
export const LineInput = z.object({
  item_name: lineText(PB_ITEM_MAX),
  qty: z.number().int().min(1).max(PB_QTY_MAX),
  unit_price: rupiah(PB_PRICE_MAX),
  note: nullableLineText(PB_LINE_NOTE_MAX).default(null),
});
export type LineInput = z.input<typeof LineInput>;
export type LineInputParsed = z.output<typeof LineInput>;

export const PersonRef = z.object({ sub: z.string(), name: z.string() });
export type PersonRef = z.infer<typeof PersonRef>;

export const OrderLine = z.object({
  id: z.uuid(),
  sub: z.string(),
  item_name: z.string(),
  qty: z.int(),
  unit_price: z.int(),
  note: z.string().nullable(),
  line_total: z.int(),
});
export type OrderLine = z.infer<typeof OrderLine>;

export const PaymentState = z.enum(["unpaid", "claimed", "confirmed"]);
export type PaymentState = z.infer<typeof PaymentState>;

export const OrderParticipant = z.object({
  sub: z.string(),
  name: z.string(),
  joined_at: z.iso.datetime(),
  subtotal: z.int(),
  /** Null until the order closes. */
  fee_share: z.int().nullable(),
  total: z.int().nullable(),
  /** Null for the payee, who paid the restaurant and owes nothing, and for people who ordered nothing. */
  payment: PaymentState.nullable(),
  paid_at: z.iso.datetime().nullable(),
  confirmed_at: z.iso.datetime().nullable(),
});
export type OrderParticipant = z.infer<typeof OrderParticipant>;

export const OrderTotals = z.object({
  items: z.int(),
  fees: z.int(),
  grand: z.int(),
});
export type OrderTotals = z.infer<typeof OrderTotals>;

export const OrderDetail = z.object({
  id: z.uuid(),
  place_name: z.string(),
  menu_url: z.string().nullable(),
  note: z.string().nullable(),
  status: OrderStatus,
  cutoff_at: z.iso.datetime(),
  closed_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
  delivery_fee: z.int(),
  service_fee: z.int(),
  fee_split: FeeSplit,
  notify_scope: NotifyScope,
  opener: PersonRef,
  payee: PersonRef,
  /** Shown only to people who joined the order (the opener always has). Null for everyone else. */
  payment_info: z.string().nullable(),
  participants: z.array(OrderParticipant),
  lines: z.array(OrderLine),
  /** Null while the order is open: fees are split among whoever ordered, so they are not known yet. */
  totals: OrderTotals.nullable(),
  /** Items so far, while open. */
  items_total: z.int(),
  me: z.object({
    joined: z.boolean(),
    is_opener: z.boolean(),
    is_payee: z.boolean(),
    /** May edit the order: the opener, or an admin who may only cancel. */
    can_manage: z.boolean(),
    can_cancel: z.boolean(),
    /** May add, edit or remove their lines right now. */
    can_order: z.boolean(),
  }),
});
export type OrderDetail = z.infer<typeof OrderDetail>;

export const OrderListItem = z.object({
  id: z.uuid(),
  place_name: z.string(),
  opener: PersonRef,
  status: OrderStatus,
  cutoff_at: z.iso.datetime(),
  participant_count: z.int(),
  joined: z.boolean(),
  /** Closed orders only, and only if the person ordered something. */
  my_total: z.int().nullable(),
  my_payment: PaymentState.nullable(),
});
export type OrderListItem = z.infer<typeof OrderListItem>;
export const OrderList = z.array(OrderListItem);

export const OrderListView = z.enum(["open", "mine", "history"]);
export type OrderListView = z.infer<typeof OrderListView>;

export const OutstandingOwe = z.object({
  order_id: z.uuid(),
  place_name: z.string(),
  payee: PersonRef,
  payment_info: z.string().nullable(),
  amount: z.int(),
  state: z.enum(["unpaid", "claimed"]),
});
export const OutstandingCollect = z.object({
  order_id: z.uuid(),
  place_name: z.string(),
  person: PersonRef,
  amount: z.int(),
  state: z.enum(["unpaid", "claimed"]),
});

/** `GET /api/pesan-bareng/outstanding`: what the person still owes, and what others still owe them as payee. */
export const Outstanding = z.object({
  owe: z.array(OutstandingOwe),
  collect: z.array(OutstandingCollect),
});
export type Outstanding = z.infer<typeof Outstanding>;

/** `GET /api/pesan-bareng/:id/text`: the WhatsApp message, in Bahasa Indonesia. */
export const OrderText = z.object({ text: z.string() });
export type OrderText = z.infer<typeof OrderText>;

/** `GET /api/pesan-bareng/people?q=`: active members, for picking a payee. */
export const PersonList = z.array(PersonRef);

export const PesanBarengErrorCode = z.enum([
  "bad_request",
  "not_found",
  "forbidden",
  "order_closed",
  "not_closed",
  "not_joined",
  "inactive",
  "payee_invalid",
  "cutoff_past",
  "cutoff_too_far",
  "cutoff_not_later",
  "too_many_lines",
  "opener_cannot_leave",
  "payments_started",
  "nothing_to_pay",
  "is_payee",
  "already_confirmed",
  "read_only",
]);
export type PesanBarengErrorCode = z.infer<typeof PesanBarengErrorCode>;
export const PesanBarengError = z.object({ error: PesanBarengErrorCode });
export type PesanBarengError = z.infer<typeof PesanBarengError>;

/** "Rp12.500": whole rupiah with dots between thousands. Negative amounts keep a leading minus. */
export function formatRupiah(amount: number): string {
  const digits = String(Math.abs(Math.trunc(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${amount < 0 ? "-" : ""}Rp${digits}`;
}
