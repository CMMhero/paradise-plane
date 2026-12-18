/**
 * A small Markdown reader for notes. It builds a tree, never HTML, so a note can show text but
 * never run anything: raw `<tags>` stay literal text and only http(s) links become links.
 *
 * Blocks: headings (`#` to `###`), bullet and numbered lists, block quotes, fenced code,
 * paragraphs. Inline: `**bold**`, `*italic*`, `` `code` ``, `[text](https://...)`.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong" | "em"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "quote"; children: Inline[] }
  | { type: "code"; text: string };

const SPAN = String.raw`[^\s*](?:[^*\n]*[^\s*])?`;
const INLINE = new RegExp(
  String.raw`(\`[^\`\n]+\`)|(\*\*${SPAN}\*\*)|(\*${SPAN}\*)|(\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\))`,
);

const isWebUrl = (href: string) => /^https?:\/\/[^\s]+$/i.test(href);

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let rest = source;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) break;
    if (match.index > 0) out.push({ type: "text", text: rest.slice(0, match.index) });
    const token = match[0];
    if (match[1]) out.push({ type: "code", text: token.slice(1, -1) });
    else if (match[2]) out.push({ type: "strong", children: parseInline(token.slice(2, -2)) });
    else if (match[3]) out.push({ type: "em", children: parseInline(token.slice(1, -1)) });
    else {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = token.slice(split + 2, -1);
      if (isWebUrl(href)) out.push({ type: "link", href, children: parseInline(label) });
      else out.push({ type: "text", text: token });
    }
    rest = rest.slice(match.index + token.length);
  }
  if (rest) out.push({ type: "text", text: rest });
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trimStart().startsWith("```")) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trimStart().startsWith("```"); i++) code.push(lines[i]!);
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        level: heading[1]!.length as 1 | 2 | 3,
        children: parseInline(heading[2]!.trim()),
      });
      continue;
    }
    const bullet = /^\s*[-*+]\s+(.+)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      flush();
      const ordered = Boolean(numbered);
      const previous = blocks.at(-1);
      const text = (bullet ?? numbered)![1]!;
      if (previous?.type === "list" && previous.ordered === ordered) previous.items.push(parseInline(text));
      else blocks.push({ type: "list", ordered, items: [parseInline(text)] });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flush();
      const previous = blocks.at(-1);
      if (previous?.type === "quote") previous.children.push({ type: "text", text: " " }, ...parseInline(quote[1]!));
      else blocks.push({ type: "quote", children: parseInline(quote[1]!) });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}
