import { CARD_ART_VERSION } from "@plaza/contracts";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { cardArtUrl } from "./card-art";

const ROOT = fileURLToPath(new URL("../../../../../", import.meta.url));

/** The only places that may name the address of a card picture: the two builders (both add the version) and the route. */
const ALLOWED: Record<string, RegExp> = {
  "packages/plaza-ui/src/components/cards/card-art.ts": /\/public\/cards\/art\/\$\{cardArtFile\(file\)\}/,
  "apps/server/src/modules/profiles/page.ts": /`\$\{artBase\}\$\{cardArtFile\(entry\.art\)\}`/,
  "apps/server/src/modules/cards/index.ts": /\.get\("\/api\/public\/cards\/art\/:file"/,
};

test("a card picture's address carries the version of the pictures", () => {
  expect(CARD_ART_VERSION).toMatch(/^[0-9a-f]{10}$/);
  expect(cardArtUrl("elbow90-cs.webp")).toMatch(
    new RegExp(`/public/cards/art/elbow90-cs\\.webp\\?v=${CARD_ART_VERSION}$`),
  );
});

test("nothing else builds that address, so no screen can show a picture the browser kept from before", () => {
  const naming: string[] = [];
  for (const dir of ["packages/plaza-ui/src", "packages/contracts/src", "apps/server/src", "apps/web"])
    for (const name of readdirSync(ROOT + dir, { recursive: true }) as string[]) {
      if (!/\.(tsx?|jsx?|css|html)$/.test(name) || /node_modules|dist\/|\.test\./.test(name)) continue;
      const text = readFileSync(`${ROOT}${dir}/${name}`, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      if (/cards\/art\b/.test(text.replace(/from "[^"]*"/g, ""))) naming.push(`${dir}/${name}`);
    }
  expect(naming.sort()).toEqual(Object.keys(ALLOWED).sort());
  for (const [file, how] of Object.entries(ALLOWED)) expect(readFileSync(ROOT + file, "utf8")).toMatch(how);
});
