/**
 * Checks for links to internet radio streams (Icecast, Shoutcast, HLS). Any host may be named,
 * so every check here is about where the link may NOT lead: no private, loopback, link-local,
 * carrier-grade NAT (the office tailnet lives in 100.64/10), multicast or metadata address, and no
 * local-only names. Pure, so the browser, the server and the worker run the same rules.
 *
 * Names are only half the story: the worker resolves every host itself, checks each address
 * with `isPublicAddress`, connects only to the address it checked, and runs the whole check again
 * on every redirect.
 */

export type StreamUrlProblem = "bad_scheme" | "host_not_allowed" | "private_address";

/** Ports a stream may use: the web ports, and the unprivileged range Icecast and Shoutcast live in. */
export function streamPortAllowed(port: number): boolean {
  return port === 80 || port === 443 || (port >= 1024 && port <= 65535);
}

const LOCAL_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet", ".corp"];

/** A host name that only means something on a private network. */
function localName(host: string): boolean {
  if (host === "localhost" || !host.includes(".")) return true;
  return LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/** Four bytes, or null when `text` is not a dotted IPv4 address. */
function parseIpv4(text: string): number[] | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  const bytes = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : Number.NaN));
  return bytes.every((byte) => byte >= 0 && byte <= 255) ? bytes : null;
}

/** Eight 16-bit groups, or null when `text` is not an IPv6 address (brackets and a zone removed first). */
function parseIpv6(raw: string): number[] | null {
  const text = raw.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!text.includes(":")) return null;
  let tail: number[] = [];
  let body = text;
  const lastColon = text.lastIndexOf(":");
  const v4 = parseIpv4(text.slice(lastColon + 1));
  if (v4) {
    tail = [(v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!];
    body = `${text.slice(0, lastColon + 1)}0:0`;
  }
  const halves = body.split("::");
  if (halves.length > 2) return null;
  const groups = (part: string) => (part ? part.split(":") : []);
  const head = groups(halves[0]!);
  const rest = halves.length === 2 ? groups(halves[1]!) : [];
  const fill = 8 - head.length - rest.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const all = [...head, ...Array.from({ length: halves.length === 2 ? fill : 0 }, () => "0"), ...rest];
  if (all.length !== 8 || !all.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return null;
  const words = all.map((group) => parseInt(group, 16));
  if (v4) words.splice(6, 2, ...tail);
  return words;
}

const inV4 = (bytes: number[], base: [number, number, number, number], bits: number): boolean => {
  const value = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
  const net = ((base[0] << 24) | (base[1] << 16) | (base[2] << 8) | base[3]) >>> 0;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (net & mask);
};

/** Ranges no stream may live in: RFC 6890 special-purpose blocks, plus the cloud metadata address. */
const V4_BLOCKED: [[number, number, number, number], number][] = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 88, 99, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 4],
  [[240, 0, 0, 0], 4],
];

function publicV4(bytes: number[]): boolean {
  return !V4_BLOCKED.some(([base, bits]) => inV4(bytes, base, bits));
}

function publicV6(words: number[]): boolean {
  const [a, b] = words as [number, number];
  const zeroUpTo = (n: number) => words.slice(0, n).every((word) => word === 0);
  // Addresses that carry an IPv4 address: judge the IPv4 one.
  const embedded = () => [words[6]! >> 8, words[6]! & 0xff, words[7]! >> 8, words[7]! & 0xff];
  if (zeroUpTo(5) && words[5] === 0xffff) return publicV4(embedded()); // ::ffff:a.b.c.d
  if (zeroUpTo(6)) return false; // ::, ::1 and the old IPv4-compatible form
  if (a === 0x64 && b === 0xff9b) return publicV4(embedded()); // NAT64
  if (a === 0x2002) return publicV4([words[1]! >> 8, words[1]! & 0xff, words[2]! >> 8, words[2]! & 0xff]); // 6to4
  if ((a & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((a & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if ((a & 0xffc0) === 0xfec0) return false; // fec0::/10 old site-local
  if ((a & 0xff00) === 0xff00) return false; // multicast
  if (a === 0x2001 && b === 0x0db8) return false; // documentation
  if (a === 0x2001 && b < 0x0200) return false; // 2001::/23 IETF protocol assignments (Teredo included)
  if (a === 0x0100 && zeroUpTo(4)) return false; // 100::/64 discard
  return true;
}

/** Whether a literal IP address (v4 or v6, brackets allowed) is on the public internet. Not an IP: false. */
export function isPublicAddress(address: string): boolean {
  const v4 = parseIpv4(address);
  if (v4) return publicV4(v4);
  const v6 = parseIpv6(address);
  return v6 ? publicV6(v6) : false;
}

export function isIpLiteral(host: string): boolean {
  return parseIpv4(host) !== null || parseIpv6(host) !== null;
}

/**
 * Why a URL may not be used as a stream, or null when it may. The URL must already be parsed by
 * WHATWG `URL`, which folds `http://2130706433/` and friends into dotted IPv4.
 */
export function streamUrlProblem(url: URL): StreamUrlProblem | null {
  if (url.protocol !== "https:" && url.protocol !== "http:") return "bad_scheme";
  if (url.username || url.password) return "host_not_allowed";
  if (url.port && !streamPortAllowed(Number(url.port))) return "host_not_allowed";
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return "host_not_allowed";
  if (isIpLiteral(host)) return isPublicAddress(host) ? null : "private_address";
  if (localName(host)) return "private_address";
  return null;
}

/** A stream link as stored and compared: parsed, fragment dropped, host lowercased. Null when refused. */
export function normaliseStreamUrl(raw: string): { ok: true; url: string } | { ok: false; error: StreamUrlProblem } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "host_not_allowed" };
  }
  const problem = streamUrlProblem(url);
  if (problem) return { ok: false, error: problem };
  url.hash = "";
  return { ok: true, url: url.toString() };
}
