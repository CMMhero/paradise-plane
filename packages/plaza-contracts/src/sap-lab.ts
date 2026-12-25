import { z } from "zod";
import { PuzzleDate } from "./games.ts";

/**
 * SAP Lab (module M11). Short practice items about how Paradise runs S/4HANA Cloud, Public
 * Edition. Two halves live here:
 *
 * - the authoring model (`SapItem`, `SapContentFile`): what a content file holds, answers
 *   included. It stays on the server; the client never receives it.
 * - the wire model (`SapItemView`, `SapAnswer`, `SapResult`, `SapDailyCard`, ...): what the API
 *   sends. A view has no answer; a result is sent only after the answer was submitted.
 *
 * Every route is under `/api/sap-lab/` and needs a signed-in user.
 */

export const SAP_TRACKS = [
  "erp-flow",
  "p2p",
  "mm",
  "ewm",
  "sd",
  "logistics",
  "stock",
  "production",
  "quality",
  "master-data",
  "finance",
] as const;
export const SapTrack = z.enum(SAP_TRACKS);
export type SapTrack = z.infer<typeof SapTrack>;

/** Names and one-line blurbs, in the order the pages list the tracks. */
export const SAP_TRACK_INFO: Record<SapTrack, { label: string; blurb: string }> = {
  "erp-flow": {
    label: "ERP flow",
    blurb: "How a sale and its documents move through SAP, and what each organizational level means.",
  },
  p2p: {
    label: "Procure to pay",
    blurb: "Requisition to payment: purchase orders, goods receipts and supplier invoices.",
  },
  mm: {
    label: "Materials (MM)",
    blurb:
      "Creating and reading a material master: types, valuation classes, movement types and the messages you meet.",
  },
  ewm: {
    label: "Warehouse (EWM)",
    blurb: "Inbound and outbound in the warehouse: tasks, bins and when stock really moves.",
  },
  sd: { label: "Sales (SD)", blurb: "Orders, deliveries, billing and returns, and why a document is stuck." },
  logistics: {
    label: "Logistics and import",
    blurb: "Checking supplier shipping documents against purchase requests and orders.",
  },
  stock: {
    label: "Stock availability",
    blurb: "AIW, AFS and ATP: what you have, what you can sell and what you can promise.",
  },
  production: {
    label: "Production (PP)",
    blurb: "Bill of material, routing, work center, production order and the confirmation that books it all.",
  },
  quality: {
    label: "Quality (QM)",
    blurb: "Inspection lots on arrival, after production and before delivery, and the decision that frees the stock.",
  },
  "master-data": {
    label: "Customers and suppliers",
    blurb: "Business partner fields and what goes wrong later when one of them is empty or wrong.",
  },
  finance: {
    label: "Finance for everyone else",
    blurb: "What your receipt, issue or invoice does in the books, and why finance calls you about it.",
  },
};

export const SapItemKind = z.enum(["order", "choice", "match", "calc", "detective", "process", "spot"]);
export type SapItemKind = z.infer<typeof SapItemKind>;

/** The statuses of the PR, PO and CIPL check, and the three verdicts of the import document cross-check. */
export const SAP_STATUS_CODES = ["NO_PR", "SUSPECT_CL", "NO_PO", "PRICE_DIFF", "OVER", "PARTIAL", "OK"] as const;
export const SAP_VERDICT_CODES = ["Cocok", "Cek", "Salah"] as const;

export const SAP_STATUS_LABEL: Record<(typeof SAP_STATUS_CODES)[number], string> = {
  NO_PR: "No purchase request found",
  SUSPECT_CL: "Line reference (c/l) does not exist",
  NO_PO: "No purchase order line",
  PRICE_DIFF: "Price differs from the order",
  OVER: "Shipped more than ordered",
  PARTIAL: "Shipped less than ordered",
  OK: "Everything matches",
};
export const SAP_VERDICT_LABEL: Record<(typeof SAP_VERDICT_CODES)[number], string> = {
  Cocok: "Cocok: the same, only written differently",
  Cek: "Cek: close, someone must look",
  Salah: "Salah: the documents disagree",
};

export const SapScheme = z.enum(["status", "verdict"]);
export type SapScheme = z.infer<typeof SapScheme>;

/** Formulas the calculator items use. `givens` keys must match; a test recomputes every answer. */
export const SAP_FORMULAS = {
  /** AFS = AIW - QTY OD - QTY BOM */
  afs: ["aiw", "qty_od", "qty_bom"],
  /** ATP = AFS + OTS + OTW1 + OTW2 - QTY SO */
  atp: ["afs", "ots", "otw1", "otw2", "qty_so"],
  /** Theoretical pipe weight in kg per metre: (OD - WT) x WT x 0.02466, OD and WT in mm, 2 decimals. */
  pipe_kg_per_m: ["od_mm", "wt_mm"],
  /** USD = ROUND(IDR / rate, 2) */
  usd_from_idr: ["idr", "rate"],
  /** Billed quantity: the PO quantity when shipped is at least 99% of it, otherwise what was shipped, never above the PO quantity. */
  billed_qty: ["po_qty", "shipped"],
  /** Line value = quantity x unit price. */
  line_value: ["qty", "unit_price"],
  /** Value of a line whose price is quoted per a number of units: qty x price / per. */
  priced_per: ["qty", "price", "per"],
  /** Invoice total = net + net x VAT%. */
  gross_amount: ["net", "vat_pct"],
  /** Component need = pieces to make x quantity per piece x (1 + scrap%). */
  bom_need: ["pieces", "per_piece", "scrap_pct"],
  /** Moving average price after a receipt: (stock x price + received x price paid) / (stock + received). */
  moving_average: ["stock", "avg_price", "received", "paid_price"],
  /** Stock in the base unit = lengths x metres each. */
  base_qty: ["lengths", "metres_each"],
} as const;
export const SapFormula = z.enum(
  Object.keys(SAP_FORMULAS) as [keyof typeof SAP_FORMULAS, ...(keyof typeof SAP_FORMULAS)[]],
);
export type SapFormula = z.infer<typeof SapFormula>;

/** A small table the player reads: a document flow, a few PR, PO and CIPL rows. Anonymised. */
export const SapExhibit = z
  .object({
    title: z.string().min(1).max(80),
    columns: z.array(z.string().min(1).max(40)).min(1).max(8),
    rows: z
      .array(z.array(z.string().max(80)))
      .min(1)
      .max(8),
  })
  .refine((table) => table.rows.every((row) => row.length === table.columns.length), {
    message: "every row needs one cell per column",
  });
export type SapExhibit = z.infer<typeof SapExhibit>;

/** What players see as the source of an item. */
export const SAP_SOURCES = [
  "SAP standard",
  "Internal SOP",
  "Warehouse practice",
  "Import checking practice",
  "Stock report definitions",
] as const;
export const SapSource = z.enum(SAP_SOURCES);
export type SapSource = z.infer<typeof SapSource>;

/** Folders of the company's own "SAP Tutorial" wiki. The wrap-up may name one by title, never by link or id. */
export const SAP_WIKI = [
  "Material Management",
  "Sales Distribution",
  "Warehouse Management",
  "Logistics",
  "Production Planning",
  "Quality Management",
  "Terminologi",
] as const;
export const SapWiki = z.enum(SAP_WIKI);
export type SapWiki = z.infer<typeof SapWiki>;

const base = {
  /** Never reused or renamed: mastery and attempts are stored against it. */
  id: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)+$/)
    .max(60),
  track: SapTrack,
  /** 1 easy, 3 hard. Practice serves new items from level 1 up. */
  level: z.int().min(1).max(3),
  title: z.string().min(3).max(80),
  prompt: z.string().min(10).max(500),
  /** Shown after answering, right or wrong. */
  explanation: z.string().min(20).max(800),
  /** The wiki folder that teaches the topic, when there is one. */
  wiki: SapWiki.optional(),
  /** A neutral label shown to players after answering. Never a repository, tool or file name. */
  source: SapSource,
  /** Where the idea came from, for authors and reviewers. Stays on the server; never sent to a client. */
  authoring_source: z.string().max(300).optional(),
  /** True when a human SAP reviewer must confirm this matches Public Edition behaviour. */
  needs_review: z.boolean(),
};

const unique = (values: readonly string[]) => new Set(values).size === values.length;

export const SapOrderItem = z.object({
  ...base,
  kind: z.literal("order"),
  /** In the correct order. The server shuffles them for the client. */
  steps: z
    .array(z.object({ label: z.string().min(2).max(90), hint: z.string().max(120).optional() }))
    .min(3)
    .max(8),
});

export const SapChoiceItem = z
  .object({
    ...base,
    kind: z.literal("choice"),
    exhibits: z.array(SapExhibit).max(2).optional(),
    options: z
      .array(z.object({ text: z.string().min(1).max(160) }))
      .min(3)
      .max(5),
    /** Index into `options`. */
    correct: z.int().nonnegative(),
  })
  .refine((item) => item.correct < item.options.length, { message: "correct must point at an option" })
  .refine((item) => unique(item.options.map((option) => option.text)), { message: "options must differ" });

export const SapMatchItem = z
  .object({
    ...base,
    kind: z.literal("match"),
    pairs: z
      .array(z.object({ left: z.string().min(1).max(60), right: z.string().min(1).max(100) }))
      .min(3)
      .max(6),
  })
  .refine((item) => unique(item.pairs.map((pair) => pair.left)), { message: "left sides must differ" })
  .refine((item) => unique(item.pairs.map((pair) => pair.right)), { message: "right sides must differ" });

export const SapCalcItem = z
  .object({
    ...base,
    kind: z.literal("calc"),
    formula: SapFormula,
    givens: z
      .array(
        z.object({
          key: z.string().min(1).max(20),
          label: z.string().min(1).max(60),
          value: z.number(),
          unit: z.string().max(12).optional(),
        }),
      )
      .min(2)
      .max(5),
    ask: z.string().min(3).max(80),
    unit: z.string().max(12),
    answer: z.number(),
    /** Absolute. 0 for whole numbers, 0.005 for amounts rounded to two decimals. */
    tolerance: z.number().nonnegative(),
  })
  .refine((item) => SAP_FORMULAS[item.formula].every((key) => item.givens.some((given) => given.key === key)), {
    message: "givens must hold every input of the formula",
  });

export const SapDetectiveItem = z
  .object({
    ...base,
    kind: z.literal("detective"),
    scheme: SapScheme,
    exhibits: z.array(SapExhibit).min(1).max(3),
    answer: z.string(),
  })
  .refine(
    (item) =>
      (item.scheme === "status"
        ? (SAP_STATUS_CODES as readonly string[])
        : (SAP_VERDICT_CODES as readonly string[])
      ).includes(item.answer),
    { message: "answer must be a code of the scheme" },
  );

/**
 * A process run: one request followed end to end. Each step asks for a decision and every option
 * says what it leads to, so a wrong choice teaches through its consequence.
 */
export const SapProcessItem = z
  .object({
    ...base,
    kind: z.literal("process"),
    /** Who asks. A role, never a name. */
    from: z.string().min(2).max(60),
    steps: z
      .array(
        z.object({
          /** The process stage, for the trail of steps: "Purchase order", "Goods receipt". */
          stage: z.string().min(2).max(32),
          ask: z.string().min(10).max(320),
          options: z
            .array(z.object({ text: z.string().min(2).max(140), outcome: z.string().min(10).max(260) }))
            .min(3)
            .max(4),
          correct: z.int().nonnegative(),
        }),
      )
      .min(5)
      .max(8),
  })
  .refine((item) => item.steps.every((step) => step.correct < step.options.length), {
    message: "correct must point at an option",
  })
  .refine((item) => item.steps.every((step) => unique(step.options.map((option) => option.text))), {
    message: "options must differ",
  });
export type SapProcessItem = z.infer<typeof SapProcessItem>;

/** A process run passes with at most this many wrong decisions. */
export const SAP_PROCESS_SLIPS = 1;

const screenShape = {
  /** The Public Edition app the practice screen imitates. */
  app: z.string().min(3).max(60),
  heading: z.string().min(2).max(60),
  sub: z.string().max(90),
  status: z.string().max(30).optional(),
  /** The button the player would press next. It does nothing. */
  action: z.string().min(2).max(24),
};

/** Where the mistake sits: fields by label (any of them counts), one table cell, or a whole table row. */
const SapSpotTarget = z.union([
  z.object({ fields: z.array(z.string()).min(1).max(2) }),
  z.object({ row: z.int().nonnegative(), column: z.string().optional() }),
]);

/**
 * Spot the error: a practice screen in the style of an app, drawn in HTML, with one mistake. The
 * player taps the wrong value and picks the fix; both must be right.
 */
export const SapSpotItem = z
  .object({
    ...base,
    kind: z.literal("spot"),
    screen: z.object({
      ...screenShape,
      groups: z
        .array(
          z.object({
            title: z.string().min(2).max(40),
            fields: z
              .array(z.object({ label: z.string().min(2).max(40), value: z.string().max(60) }))
              .min(1)
              .max(6),
          }),
        )
        .min(1)
        .max(3),
      table: SapExhibit.optional(),
    }),
    wrong: SapSpotTarget,
    fixes: z.array(z.string().min(2).max(140)).min(3).max(4),
    /** Index into `fixes`. */
    correct: z.int().nonnegative(),
  })
  .refine((item) => item.correct < item.fixes.length, { message: "correct must point at a fix" })
  .refine((item) => unique(item.fixes), { message: "fixes must differ" })
  .refine((item) => unique(item.screen.groups.flatMap((group) => group.fields.map((field) => field.label))), {
    message: "field labels must differ on one screen",
  })
  .refine(
    (item) => {
      const { wrong, screen } = item;
      if ("fields" in wrong) {
        const labels = screen.groups.flatMap((group) => group.fields.map((field) => field.label));
        return wrong.fields.every((label) => labels.includes(label));
      }
      if (!screen.table || wrong.row >= screen.table.rows.length) return false;
      return wrong.column === undefined || screen.table.columns.includes(wrong.column);
    },
    { message: "the wrong value must be on the screen" },
  );
export type SapSpotItem = z.infer<typeof SapSpotItem>;

export const SapItem = z.discriminatedUnion("kind", [
  SapOrderItem,
  SapChoiceItem,
  SapMatchItem,
  SapCalcItem,
  SapDetectiveItem,
  SapProcessItem,
  SapSpotItem,
]);
export type SapItem = z.infer<typeof SapItem>;

/** One file of the question bank: the items of one track at one version. Bump `version` when you edit it. */
export const SapContentFile = z
  .object({ version: z.int().positive(), track: SapTrack, items: z.array(SapItem).min(1) })
  .refine((file) => file.items.every((item) => item.track === file.track), {
    message: "every item must belong to the file's track",
  });
export type SapContentFile = z.infer<typeof SapContentFile>;

// ---- wire model ----

const viewBase = {
  id: z.string(),
  track: SapTrack,
  level: z.int().min(1).max(3),
  title: z.string(),
  prompt: z.string(),
  needs_review: z.boolean(),
};

const IdText = z.object({ id: z.string(), text: z.string() });

/** One step of a process run as the player sees it. Only steps already reached are ever sent. */
export const SapRunStep = z.object({ stage: z.string(), ask: z.string(), options: z.array(IdText) });
export type SapRunStep = z.infer<typeof SapRunStep>;

const SpotCell = z.object({ id: z.string(), text: z.string() });

export const SapScreenView = z.object({
  app: z.string(),
  heading: z.string(),
  sub: z.string(),
  status: z.string().nullable(),
  action: z.string(),
  groups: z.array(
    z.object({
      title: z.string(),
      fields: z.array(z.object({ id: z.string(), label: z.string(), value: z.string() })),
    }),
  ),
  table: z.object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(SpotCell)) }).nullable(),
});
export type SapScreenView = z.infer<typeof SapScreenView>;

export const SapItemView = z.discriminatedUnion("kind", [
  z.object({
    ...viewBase,
    kind: z.literal("order"),
    /** Shuffled. Ids carry no position. */
    steps: z.array(z.object({ id: z.string(), label: z.string(), hint: z.string().nullable() })),
  }),
  z.object({
    ...viewBase,
    kind: z.literal("choice"),
    exhibits: z.array(SapExhibit),
    options: z.array(IdText),
  }),
  z.object({ ...viewBase, kind: z.literal("match"), lefts: z.array(IdText), rights: z.array(IdText) }),
  z.object({
    ...viewBase,
    kind: z.literal("calc"),
    givens: z.array(z.object({ label: z.string(), value: z.number(), unit: z.string().nullable() })),
    ask: z.string(),
    unit: z.string(),
  }),
  z.object({
    ...viewBase,
    kind: z.literal("detective"),
    scheme: SapScheme,
    exhibits: z.array(SapExhibit),
    choices: z.array(z.object({ code: z.string(), label: z.string() })),
  }),
  z.object({
    ...viewBase,
    kind: z.literal("process"),
    from: z.string(),
    total: z.int().positive(),
    first: SapRunStep,
  }),
  z.object({ ...viewBase, kind: z.literal("spot"), screen: SapScreenView, fixes: z.array(IdText) }),
]);
export type SapItemView = z.infer<typeof SapItemView>;

export const SapAnswer = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("order"), order: z.array(z.string().max(40)).max(12) }),
  z.object({ kind: z.literal("choice"), option: z.string().max(40) }),
  z.object({
    kind: z.literal("match"),
    pairs: z.array(z.object({ left: z.string().max(40), right: z.string().max(40) })).max(12),
  }),
  z.object({ kind: z.literal("calc"), value: z.number().finite() }),
  z.object({ kind: z.literal("detective"), pick: z.string().max(20) }),
  z.object({ kind: z.literal("process"), picks: z.array(z.string().max(40)).max(8) }),
  z.object({ kind: z.literal("spot"), target: z.string().max(40), fix: z.string().max(40) }),
]);
export type SapAnswer = z.infer<typeof SapAnswer>;

/** A decision already made in a process run: what was picked, what it led to, and the better choice. */
export const SapRunTrace = z.object({
  stage: z.string(),
  ask: z.string(),
  picked: z.string(),
  right: z.boolean(),
  outcome: z.string(),
  /** Null when the pick was right. */
  best: z.object({ text: z.string(), outcome: z.string() }).nullable(),
});
export type SapRunTrace = z.infer<typeof SapRunTrace>;

/** A process run in progress. `picks` are the option ids so far; `next` is null once every step is decided. */
export const SapRun = z.object({
  item_id: z.string(),
  picks: z.array(z.string()),
  trace: z.array(SapRunTrace),
  next: SapRunStep.nullable(),
});
export type SapRun = z.infer<typeof SapRun>;

export const SapRunRequest = z.object({
  item_id: z.string().max(60),
  mode: z.enum(["daily", "practice"]),
  /** How many decisions the client has seen. A mismatch returns the stored run and changes nothing. */
  step: z.int().min(0).max(8),
  option: z.string().max(40),
});
export type SapRunRequest = z.infer<typeof SapRunRequest>;

export const SapReveal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("order"), order: z.array(z.string()) }),
  z.object({ kind: z.literal("choice"), option: z.string() }),
  z.object({ kind: z.literal("match"), pairs: z.array(z.object({ left: z.string(), right: z.string() })) }),
  z.object({ kind: z.literal("calc"), value: z.number(), unit: z.string() }),
  z.object({ kind: z.literal("detective"), pick: z.string() }),
  z.object({ kind: z.literal("process"), picks: z.array(z.string()) }),
  z.object({ kind: z.literal("spot"), targets: z.array(z.string()).min(1), fix: z.string() }),
]);
export type SapReveal = z.infer<typeof SapReveal>;

/** Sent only after an answer was submitted for the item. */
export const SapResult = z.object({
  item_id: z.string(),
  correct: z.boolean(),
  reveal: SapReveal,
  explanation: z.string(),
  /** The takeaway in one sentence, for the wrap-up. */
  lesson: z.string().default(""),
  source: z.string(),
  /** Wiki folder that teaches this, by title. */
  wiki: SapWiki.nullable().default(null),
  needs_review: z.boolean(),
  /** The decisions of a process run, in order. */
  trace: z.array(SapRunTrace).default([]),
});
export type SapResult = z.infer<typeof SapResult>;

/** The parts of a Daily SAP, in playing order. Days from before 2.47 have no parts. */
export const SAP_DAILY_PARTS = ["warm-up", "review", "spot", "process"] as const;
export const SapDailyPart = z.enum(SAP_DAILY_PARTS);
export type SapDailyPart = z.infer<typeof SapDailyPart>;
export const SAP_DAILY_SIZE = SAP_DAILY_PARTS.length;

/** The area of work a person's warm-up leans towards. */
export const SAP_AREAS = ["all", "sales", "purchasing", "warehouse", "production", "quality", "finance"] as const;
export const SapArea = z.enum(SAP_AREAS);
export type SapArea = z.infer<typeof SapArea>;
export const SAP_AREA_INFO: Record<SapArea, { label: string; tracks: readonly SapTrack[] }> = {
  all: { label: "A bit of everything", tracks: SAP_TRACKS },
  sales: { label: "Sales", tracks: ["sd", "master-data", "stock", "erp-flow"] },
  purchasing: { label: "Purchasing and import", tracks: ["p2p", "logistics", "mm", "master-data"] },
  warehouse: { label: "Warehouse and logistics", tracks: ["ewm", "stock", "mm", "logistics"] },
  production: { label: "Production", tracks: ["production", "quality", "mm", "ewm"] },
  quality: { label: "Quality", tracks: ["quality", "production", "ewm"] },
  finance: { label: "Finance", tracks: ["finance", "p2p", "sd", "master-data"] },
};
export const SapAreaRequest = z.object({ area: SapArea });

export const SapDailyStats = z.object({
  played: z.int().nonnegative(),
  perfect: z.int().nonnegative(),
  current_streak: z.int().nonnegative(),
  max_streak: z.int().nonnegative(),
  /** Mean correct answers per finished day, one decimal. */
  average: z.number().nonnegative(),
});
export type SapDailyStats = z.infer<typeof SapDailyStats>;

export const SapDailyStatus = z.enum(["new", "playing", "done"]);
export type SapDailyStatus = z.infer<typeof SapDailyStatus>;

/** `GET /api/sap-lab/daily`. Items already answered carry their result; the rest carry no answer. */
export const SapDailyCard = z.object({
  date: PuzzleDate,
  number: z.int().positive(),
  status: SapDailyStatus,
  items: z.array(
    z.object({
      view: SapItemView,
      result: SapResult.nullable(),
      part: SapDailyPart.nullable().default(null),
      /** A process run in progress. */
      run: SapRun.nullable().default(null),
    }),
  ),
  /** Whose warm-up this is, and where that came from: the person's pick, their department, or neither. */
  area: z
    .object({ value: SapArea, source: z.enum(["picked", "department", "none"]) })
    .default({ value: "all", source: "none" }),
  score: z.int().nonnegative().nullable(),
  /** Spoiler-free text for chat, present once all items are answered. */
  share: z.string().nullable(),
  stats: SapDailyStats,
});
export type SapDailyCard = z.infer<typeof SapDailyCard>;

export const SapDailyAnswerRequest = z.object({ date: PuzzleDate, item_id: z.string().max(60), answer: SapAnswer });
export type SapDailyAnswerRequest = z.infer<typeof SapDailyAnswerRequest>;

export const SapMastery = z.object({
  /** Leitner box 1 to 5. Boxes 4 and 5 count as mastered. */
  box: z.int().min(1).max(5),
  due_on: PuzzleDate,
  /** Moved up a box by this answer. */
  promoted: z.boolean(),
  /** Dropped back to box 1 by this answer. */
  reset: z.boolean(),
});
export type SapMastery = z.infer<typeof SapMastery>;

export const SapTrackProgress = z.object({
  track: SapTrack,
  label: z.string(),
  total: z.int().nonnegative(),
  /** Never answered. */
  unseen: z.int().nonnegative(),
  /** Boxes 1 to 3. */
  learning: z.int().nonnegative(),
  /** Boxes 4 and 5. */
  mastered: z.int().nonnegative(),
  /** Seen items due today or earlier. */
  due: z.int().nonnegative(),
  /** Items per box 1 to 5. */
  boxes: z.array(z.int().nonnegative()).length(5),
  next_due_on: PuzzleDate.nullable(),
  is_mastered: z.boolean(),
});
export type SapTrackProgress = z.infer<typeof SapTrackProgress>;

/** `GET /api/sap-lab/progress` */
export const SapProgress = z.object({ tracks: z.array(SapTrackProgress) });
export type SapProgress = z.infer<typeof SapProgress>;

/** `GET /api/sap-lab/practice/<track>/next`. `item` is null when nothing is due and nothing is new. */
export const SapPracticeNext = z.object({
  track: SapTrack,
  item: SapItemView.nullable(),
  run: SapRun.nullable().default(null),
  due: z.int().nonnegative(),
  fresh: z.int().nonnegative(),
  next_due_on: PuzzleDate.nullable(),
  /** True when the item is served as extra practice: not due, so a right answer does not move it up. */
  extra: z.boolean(),
});
export type SapPracticeNext = z.infer<typeof SapPracticeNext>;

export const SapPracticeAnswerRequest = z.object({ item_id: z.string().max(60), answer: SapAnswer });
export type SapPracticeAnswerRequest = z.infer<typeof SapPracticeAnswerRequest>;

export const SapPracticeResult = z.object({
  result: SapResult,
  mastery: SapMastery,
  progress: SapTrackProgress,
});
export type SapPracticeResult = z.infer<typeof SapPracticeResult>;

export const SapLabErrorCode = z.enum([
  "unknown_track",
  "unknown_item",
  "bad_answer",
  "day_changed",
  "already_answered",
  "not_in_daily",
  "daily_locked",
]);
export type SapLabErrorCode = z.infer<typeof SapLabErrorCode>;
export const SapLabError = z.object({ error: SapLabErrorCode });
export type SapLabError = z.infer<typeof SapLabError>;
