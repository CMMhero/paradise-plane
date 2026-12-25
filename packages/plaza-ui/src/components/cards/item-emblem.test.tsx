import { ITEM_PACK_KINDS } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vite-plus/test";
import { ItemEmblem } from "./item-emblem";
import { EMBLEM_SHAPES } from "./item-emblem-shapes";

test("each item pack has an emblem of its own, with one gold accent, that keeps its colors beside others", () => {
  const html = renderToStaticMarkup(
    <>
      {[...ITEM_PACK_KINDS, ...ITEM_PACK_KINDS].map((kind, i) => (
        <ItemEmblem key={i} kind={kind} />
      ))}
    </>,
  );
  for (const kind of ITEM_PACK_KINDS) expect(EMBLEM_SHAPES[kind].filter(([part]) => part === "g")).toHaveLength(1);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id!);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
});
