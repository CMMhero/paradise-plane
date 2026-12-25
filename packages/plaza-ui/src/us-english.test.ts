import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";

/** The words people read are US English, as in Space (its `us-english.test.ts`). Names in code and stored keys keep their spelling. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const BRITISH =
  /\b(enquir\w*|cancell(ed|ing)|(colour|favour|behaviour|honour|neighbour|labour|flavour|rumour|harbour|armour|odour)\w*|(multi|re|dis)colour\w*|centre[ds]?|(kilo|milli|centi)?metres?|(milli)?litres?|theatres?|fibres?|(organ|recogn|custom|personal|optim|summar|priorit|categor|synchron|author|initial|final|util|visual|standard|apolog|emphas|real|memor|special|minim|maxim|general)is(e|es|ed|er|ing|ation|ations)|analys(e|ed|ing)|labell(ed|ing)|travell(ed|ing|er)|modell(ed|ing)|signall(ed|ing)|jewell\w*|catalogue|licence|defence|programmes?|greys?|greyish|whilst|learnt|judgement|enrol|fulfil|tyres?|kerbs?|aluminium|moustaches?|pyjamas|plough\w*|moulds?|moulded|cosy|cosier|storeys?|cheques?|draughts?|practis(e|ed|ing)|artefacts?)\b/i;
/** Word lists where both spellings are right answers, and SQL kept for the record. */
const SKIP = /group-up\/(general|generate|industry)|kata-pipa\/answers|db\/unused/;
/** Read by the machine, not by people: ids, class names, paths. */
const isCopy = (text: string): boolean => /[A-Z]/.test(text) || /\s/.test(text.trim());
/** Comments (skipped), then strings and templates; then the text between two tags. */
const TOKENS = /\/\*[\s\S]*?\*\/|(?<!:)\/\/.*|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
const JSX_TEXT = />([^<>{}=;()]+)</g;

function copyIn(source: string): string[] {
  const found: string[] = [];
  const code = source.replace(TOKENS, (_token, plain?: string, template?: string) => {
    const text = plain ?? template?.replace(/\$\{[^}]*\}/g, "");
    if (text !== undefined) found.push(text);
    return plain === undefined && template === undefined ? "" : '""';
  });
  for (const [, text] of code.matchAll(JSX_TEXT)) found.push(text!);
  return found.filter((text) => isCopy(text) && BRITISH.test(text)).map((text) => text.trim());
}

test("the words people read use US spelling", () => {
  const found: string[] = [];
  for (const dir of ["packages/plaza-ui/src", "packages/contracts/src", "apps/server/src", "apps/web/src"])
    for (const name of readdirSync(ROOT + dir, { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(name) || /\.test\.|test-util/.test(name) || SKIP.test(name)) continue;
      for (const text of copyIn(readFileSync(`${ROOT}${dir}/${name}`, "utf8")))
        found.push(`${dir}/${name}: ${text.slice(0, 160)}`);
    }
  expect(found).toEqual([]);
}, 60_000);
