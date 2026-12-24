/** The leader's little gold crown, in the medals' flat style. Decorative: the place is said in words. */
export function CrownMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 24" className={className} aria-hidden>
      <path d="M4 23 1 5l8 6 7-10 7 10 8-6-3 18Z" fill="#a8650a" />
      <path d="M5.4 20 3.1 7.6 9.4 12.3 16 3l6.6 9.3 6.3-4.7L26.6 20Z" fill="#f5b92e" />
      <path d="M16 3l6.6 9.3 6.3-4.7L26.6 20H16Z" fill="#e5a31c" />
      <circle cx="16" cy="14.6" r="2.2" fill="#fffaf0" />
    </svg>
  );
}
