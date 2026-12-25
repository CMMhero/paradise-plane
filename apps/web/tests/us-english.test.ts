import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/** The English text people read is US English. Keys and `{variables}` keep whatever name they have. */
const LOCALE = resolve(__dirname, "../../../packages/i18n/src/locales/en");
const BRITISH =
  /\b(enquir\w*|cancell(ed|ing)|(colour|favour|behaviour|honour|neighbour|labour|flavour)\w*|centred?|metres?|litres?|(organ|recogn|custom|personal|optim|summar|priorit|categor|synchron|author|initial|final|util|visual|standard|local|apolog|emphas)is(e|es|ed|ing|ation|ations)|analys(e|ed|ing)|labell(ed|ing)|travell(ed|ing|er)|modell(ed|ing)|catalogue|licence|programme|grey|whilst|learnt|judgement|enrol|fulfil)\b/i;

const texts = (value: unknown, path: string): [string, string][] =>
  typeof value === "string"
    ? [[path, value.replace(/\{[^}]*\}/g, "")]]
    : value && typeof value === "object"
      ? Object.entries(value).flatMap(([key, child]) => texts(child, `${path}.${key}`))
      : [];

describe("English copy", () => {
  it.each(readdirSync(LOCALE).filter((file) => file.endsWith(".json")))("%s uses US spelling", (file) => {
    const all = texts(JSON.parse(readFileSync(resolve(LOCALE, file), "utf8")), file);
    expect(all.filter(([, text]) => BRITISH.test(text))).toEqual([]);
  });
});
