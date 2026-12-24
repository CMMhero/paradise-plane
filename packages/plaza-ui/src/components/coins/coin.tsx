import { cn } from "../../lib/utils";

/**
 * The Plaza coin and the XP mark, the one drawing of each (the pack bonus moment, the shop, the toasts):
 * a struck disc with a thickness under it, one flat colour and one shade step, like the medals.
 * Decorative: the amount and its word stand beside it.
 */
export function CoinArt({ id = "coins", className }: { id?: "coins" | "xp"; className?: string }) {
  const xp = id === "xp";
  return (
    <svg viewBox="0 0 64 64" className={cn("inline-block size-4 shrink-0", className)} data-coin={id} aria-hidden>
      <circle cx="32" cy="34" r="29" fill={xp ? "#3b2a8c" : "#a8650a"} />
      <circle cx="32" cy="31" r="29" fill={xp ? "#7c5cff" : "#f5b92e"} />
      <path d="M32 2a29 29 0 0 1 0 58Z" fill={xp ? "#6444ea" : "#e5a31c"} />
      <circle cx="32" cy="31" r="22" fill="none" stroke={xp ? "#c9bcff" : "#ffe08a"} strokeWidth="2.5" />
      {xp ? (
        <path d="m32 15 4.7 9.7 10.6 1.5-7.7 7.4 1.9 10.6L32 39.2l-9.5 5 1.9-10.6-7.7-7.4 10.6-1.5Z" fill="#fff" />
      ) : (
        <path d="M25 18h10a9 9 0 0 1 0 18h-4v9h-6Zm6 5.5v7h3.5a3.5 3.5 0 0 0 0-7Z" fill="#8a4f05" />
      )}
      <path
        d="M13 22a21 21 0 0 1 10-10"
        stroke="#fff"
        strokeOpacity=".75"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
