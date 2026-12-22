import type { RadioPerson } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { PlazaFeaturesContext } from "../../plaza-context";
import { ListenerFaces, ListenersList } from "./listeners-list";

const people: RadioPerson[] = [
  { sub: "b", name: "Budi", avatar_url: null },
  { sub: "a", name: "Ani", avatar_url: null },
];

describe("radio listeners open profiles", () => {
  test("each listener row is one button for their profile, you first", () => {
    const html = renderToStaticMarkup(<ListenersList listeners={people} you="b" />);
    const labels = [...html.matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1]);
    expect(labels).toEqual(["Open Budi&#x27;s profile", "Open Ani&#x27;s profile"]);
    expect(html).toContain("(you)");
  });

  test("the faces row opens profiles too, and stays plain text when profiles are off", () => {
    expect(renderToStaticMarkup(<ListenerFaces listeners={people} you={null} />)).toContain(
      'aria-label="Open Ani&#x27;s profile"',
    );
    const off = renderToStaticMarkup(
      <PlazaFeaturesContext.Provider value={["radio"]}>
        <ListenerFaces listeners={people} you={null} />
      </PlazaFeaturesContext.Provider>,
    );
    expect(off).not.toContain("<button");
    expect(off).toContain("Ani");
  });
});
