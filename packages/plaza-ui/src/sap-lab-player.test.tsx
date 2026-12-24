import type { SapAnswer, SapItemView, SapResult } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    DocumentFragment: window.DocumentFragment,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    Node: window.Node,
    Element: window.Element,
    HTMLSelectElement: window.HTMLSelectElement,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const order: SapItemView = {
  id: "t-order",
  track: "p2p",
  kind: "order",
  level: 1,
  title: "Order",
  prompt: "Put the steps in order.",
  needs_review: false,
  steps: [
    { id: "b", label: "Second", hint: null },
    { id: "a", label: "First", hint: null },
    { id: "c", label: "Third", hint: null },
  ],
};

async function mount(view: SapItemView, result: SapResult | null, onSubmit: (answer: SapAnswer) => void) {
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { ItemPlayer } = await import("./components/sap-lab/item-player");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  await React.act(async () => {
    root.render(<ItemPlayer view={view} result={result} pending={false} onSubmit={onSubmit} />);
  });
  return { React, container, unmount: () => React.act(async () => root.unmount()) };
}

const labels = (container: HTMLElement) =>
  [...container.querySelectorAll("ol > li")].map((li) => li.querySelector("span.text-14")?.textContent);

describe("SAP Lab item player", () => {
  test("ordering works from the keyboard: move up and down buttons reorder the steps and the answer", async () => {
    const submitted: SapAnswer[] = [];
    const { React, container, unmount } = await mount(order, null, (answer) => submitted.push(answer));
    expect(labels(container as unknown as HTMLElement)).toEqual(["Second", "First", "Third"]);

    const button = (name: string) =>
      container.querySelector(`button[aria-label="${name}"]`) as unknown as HTMLButtonElement;
    expect(button("Move up: Second").disabled).toBe(true);
    expect(button("Move down: Third").disabled).toBe(true);
    await React.act(async () => button("Move down: Second").click());
    expect(labels(container as unknown as HTMLElement)).toEqual(["First", "Second", "Third"]);
    expect(container.querySelector('[role="status"]')?.textContent).toContain("Second moved to position 2 of 3");

    await React.act(async () =>
      (
        [...container.querySelectorAll("button")].find(
          (b) => b.textContent === "Check answer",
        ) as unknown as HTMLButtonElement
      ).click(),
    );
    expect(submitted).toEqual([{ kind: "order", order: ["a", "b", "c"] }]);
    await unmount();
  });

  test("after the answer the controls are gone and the explanation and source show", async () => {
    const result: SapResult = {
      item_id: "t-order",
      correct: false,
      reveal: { kind: "order", order: ["a", "b", "c"] },
      explanation: "Because the order matters.",
      lesson: "Because the order matters.",
      source: "A source note",
      wiki: "Material Management",
      trace: [],
      needs_review: false,
    };
    const { container, unmount } = await mount(order, result, () => {});
    expect(container.querySelector('button[aria-label^="Move"]')).toBeNull();
    expect(container.textContent).toContain("Not quite");
    expect(container.textContent).toContain("Because the order matters.");
    expect(container.textContent).toContain("Source: A source note · Wiki: SAP Tutorial, Material Management");
    await unmount();
  });

  test("a match item cannot be sent until every row has its own match", async () => {
    const match: SapItemView = {
      id: "t-match",
      track: "mm",
      kind: "match",
      level: 1,
      title: "Match",
      prompt: "Match each one.",
      needs_review: true,
      lefts: [
        { id: "l1", text: "HAWA" },
        { id: "l2", text: "ROH" },
      ],
      rights: [
        { id: "r2", text: "Raw" },
        { id: "r1", text: "Trading" },
      ],
    };
    const { React, container, unmount } = await mount(match, null, () => {});
    expect(container.textContent).toContain("Unreviewed");
    const submit = [...container.querySelectorAll("button")].find(
      (b) => b.textContent === "Check answer",
    ) as unknown as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    // Each row is a Radix Select: Enter opens it, Enter on an option picks it.
    const key = (target: Element, name: string) =>
      React.act(async () => {
        target.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true }) as unknown as Event);
      });
    const option = (text: string) =>
      [...window.document.querySelectorAll('[role="option"]')].find(
        (o) => o.textContent === text,
      ) as unknown as Element;
    const rows = [...container.querySelectorAll('[role="combobox"]')] as unknown as Element[];
    expect(rows).toHaveLength(2);
    await key(rows[0]!, "Enter");
    await key(option("Trading"), "Enter");
    expect(rows[0]!.textContent).toBe("Trading");
    expect(submit.disabled).toBe(true);
    // A right already matched is not offered to another row.
    await key(rows[1]!, "Enter");
    expect(option("Trading")?.getAttribute("aria-disabled")).toBe("true");
    await key(option("Raw"), "Enter");
    expect(submit.disabled).toBe(false);
    await unmount();
  });

  const click = (
    React: typeof import("react"),
    container: { querySelectorAll: (q: string) => Iterable<unknown> },
    text: string,
  ) =>
    React.act(async () => {
      const found = [...container.querySelectorAll("button")].find((b) =>
        (b as HTMLElement).textContent?.includes(text),
      ) as HTMLButtonElement;
      found.click();
    });

  test("spot the error: tapping a value opens the fixes, and value and fix are sent together", async () => {
    const spot: SapItemView = {
      id: "t-spot",
      track: "p2p",
      kind: "spot",
      level: 1,
      title: "Spot",
      prompt: "One value is wrong.",
      needs_review: false,
      screen: {
        app: "Manage Purchase Orders",
        heading: "New Purchase Order",
        sub: "",
        status: null,
        action: "Create",
        groups: [{ title: "Item 10", fields: [{ id: "f1", label: "Plant", value: "7010" }] }],
        table: { title: "Items", columns: ["Batch"], rows: [[{ id: "c1", text: "" }]] },
      },
      fixes: [
        { id: "x1", text: "Plant 7020" },
        { id: "x2", text: "Plant 7030" },
        { id: "x3", text: "No plant" },
      ],
    };
    const submitted: SapAnswer[] = [];
    const { React, container, unmount } = await mount(spot, null, (answer) => submitted.push(answer));
    expect(container.textContent).toContain("Tap the value that is wrong");
    expect(container.textContent).not.toContain("Plant 7020");
    expect(container.querySelector('button[aria-label="Batch: empty"]')).not.toBeNull();
    await click(React, container, "7010");
    await React.act(async () => (container.querySelector('[role="radio"]') as unknown as HTMLButtonElement).click());
    await click(React, container, "Check answer");
    expect(submitted).toEqual([{ kind: "spot", target: "f1", fix: "x1" }]);
    await unmount();
  });

  test("a process run shows one step, then where the decision led, and the better choice", async () => {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { ProcessRun } = await import("./components/sap-lab/process-run");
    const step = (n: number) => ({
      stage: `Stage ${n}`,
      ask: `Question ${n}?`,
      options: ["a", "b", "c"].map((id) => ({ id: `${id}${n}`, text: `Option ${id}${n}` })),
    });
    const view: Extract<SapItemView, { kind: "process" }> = {
      id: "t-run",
      track: "sd",
      kind: "process",
      level: 1,
      title: "Run",
      prompt: "Please help.",
      needs_review: false,
      from: "Sales",
      total: 5,
      first: step(1),
    };
    const steps: unknown[] = [];
    const container = window.document.createElement("div");
    window.document.body.append(container);
    const root = createRoot(container as unknown as Element);
    const show = (run: import("@plaza/contracts").SapRun | null) =>
      React.act(async () =>
        root.render(
          <ProcessRun
            view={view}
            run={run}
            busy={false}
            error={false}
            onStep={(...given) => steps.push(given)}
            onFinish={() => {}}
          />,
        ),
      );
    await show(null);
    expect(container.textContent).toContain("Question 1?");
    await React.act(async () => (container.querySelector('[role="radio"]') as unknown as HTMLButtonElement).click());
    await click(React, container, "Decide");
    expect(steps).toEqual([[0, "a1"]]);
    await show({
      item_id: "t-run",
      picks: ["a1"],
      trace: [
        {
          stage: "Stage 1",
          ask: "Question 1?",
          picked: "Option a1",
          right: false,
          outcome: "It goes wrong.",
          best: { text: "Option b1", outcome: "It goes well." },
        },
      ],
      next: step(2),
    });
    expect(container.textContent).toContain("It goes wrong.");
    expect(container.textContent).toContain("Better: Option b1.");
    expect(container.textContent).not.toContain("Question 2?");
    await click(React, container, "Go on");
    expect(container.textContent).toContain("Question 2?");
    await React.act(async () => root.unmount());
  });
});
