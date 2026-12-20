import { Window } from "happy-dom";
import { afterAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });
for (const name of ["window", "document", "navigator", "HTMLElement", "Node"] as const)
  Object.defineProperty(globalThis, name, { value: name === "window" ? window : window[name], configurable: true });
afterAll(() => window.close());

const brand = { name: "PT Paradise Perkasa", tagline: "Piping materials" };

async function mount(logo_url: string | null) {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { Logo } = await import("./widgets");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  await act(async () => root.render(<Logo data={{ ...brand, logo_url }} />));
  return {
    container: container as unknown as Element,
    fail: () => act(async () => void container.querySelector("img")!.dispatchEvent(new window.Event("error"))),
  };
}

describe("Company logo tile", () => {
  test("draws the workspace logo", async () => {
    const { container } = await mount("https://space.test/api/assets/v2/static/1/");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://space.test/api/assets/v2/static/1/");
    expect(container.querySelector(".mark")).toBeNull();
  });

  test("falls back to the mark when there is no logo", async () => {
    const { container } = await mount(null);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".mark b")?.textContent).toBe("PT PARADISE PERKASA");
  });

  test("falls back to the mark when the image fails to load", async () => {
    const { container, fail } = await mount("https://space.test/dead.png");
    await fail();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".mark b")?.textContent).toBe("PT PARADISE PERKASA");
  });
});
