/**
 * `url` when a link may point there, else undefined: an absolute `http:` or `https:` URL, or a
 * path on this origin (one leading `/`). React does not block `javascript:` hrefs, and the host,
 * a board feed or a saved profile can hand us any text, so every href built from such data goes
 * through here. `//evil.test` and `/\evil.test` are other origins to a browser and are refused.
 */
export function safeHref(url: string | null | undefined): string | undefined {
  if (typeof url !== "string") return undefined;
  const value = url.trim();
  // Browsers drop tabs and newlines inside a URL, so `/\t/evil.test` would become `//evil.test`.
  if (value === "" || /\p{Cc}/u.test(value)) return undefined;
  if (value.startsWith("/")) return /^\/[/\\]/.test(value) ? undefined : value;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return undefined;
  }
  return parsed.protocol === "https:" || parsed.protocol === "http:" ? value : undefined;
}
