import type { CSSProperties } from "react";

export type CupTone = "gold" | "silver" | "bronze" | "division";

const CUP: Record<CupTone, { main: string; light: string; dark: string }> = {
  gold: { main: "#f0b94a", light: "#ffe29a", dark: "#b97a14" },
  silver: { main: "#cfd6df", light: "#f4f7fa", dark: "#8a94a3" },
  bronze: { main: "#c0763a", light: "#e8a770", dark: "#7d4720" },
  division: { main: "#ff9ad5", light: "#ffd0ec", dark: "#b34b8a" },
};

/** A small inline-SVG cup: no three.js at runtime. Tone picks gold, silver, bronze or the division pink. */
export function TrophyCup({ tone, className, style }: { tone: CupTone; className?: string; style?: CSSProperties }) {
  const c = CUP[tone];
  const id = `cup-${tone}`;
  return (
    <svg viewBox="0 0 140 100" className={className} style={style} role="img" aria-label={`${tone} cup`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.5" stopColor={c.main} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
      </defs>
      <path d="M38 16C14 16 14 48 40 52" fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" />
      <path d="M102 16c24 0 24 32-2 36" fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" />
      <path d="M36 10h68v22c0 22-14 34-34 34S36 54 36 32z" fill={`url(#${id})`} />
      <path d="M46 16h10v30c-6-4-10-12-10-22z" fill="#fff" opacity=".28" />
      <path d="M64 64h12v14H64z" fill={c.dark} />
      <path d="M48 78h44l4 12H44z" fill={`url(#${id})`} />
      <rect x="40" y="90" width="60" height="6" rx="3" fill={c.dark} />
      <path d="M70 20l4 9 10 1-7.5 6.5 2.5 9.5-9-5.5-9 5.5 2.5-9.5L56 30l10-1z" fill="#fff" opacity=".85" />
    </svg>
  );
}
