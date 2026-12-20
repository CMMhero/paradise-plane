import type { RadioPerson } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { ListenerFaces, ListenersList } from "./listeners-list";

const person = (sub: string, name: string): RadioPerson => ({ sub, name, avatar_url: null });
const people = [person("citra", "Citra"), person("ana", "Ana"), person("budi", "Budi")];

describe("listeners", () => {
  test("the Radio page list shows everyone tuned in, you first and marked", () => {
    const html = renderToStaticMarkup(<ListenersList listeners={people} you="budi" />);
    expect(html).toContain("Listening (3)");
    expect(html.indexOf("Budi")).toBeLessThan(html.indexOf("Ana"));
    expect(html.indexOf("Ana")).toBeLessThan(html.indexOf("Citra"));
    expect(html).toContain("(you)");
  });

  test("faces show a few with the rest counted, and nothing for an empty room", () => {
    const html = renderToStaticMarkup(<ListenerFaces listeners={people} you="ana" total={7} max={2} />);
    expect(html).toContain('aria-label="Listening: 7"');
    expect(html).toContain("Ana (you)");
    expect(html).toContain("Budi");
    expect(html).not.toContain("Citra");
    expect(html).toContain("+5");
    expect(renderToStaticMarkup(<ListenerFaces listeners={[]} you="ana" />)).toBe("");
  });
});
