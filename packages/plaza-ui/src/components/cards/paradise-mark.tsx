/** The Paradise Perkasa mark, traced on a 652 × 582 grid (same polygon as `features/lobby/paradise-mark.ts`). */
const MARK_PATH =
  "M0 120 326 0 652 120V237L555 200V500L652 537V582H0V537L97 500V200L0 237ZM228 152 326 115 424 152V195L326 160 228 197ZM228 280 326 237 424 278V496H228Z";

export function ParadiseMark({ fill = "#ED1C24", className }: { fill?: string; className?: string }) {
  return (
    <svg viewBox="0 0 652 582" role="img" aria-label="Paradise Perkasa" className={className}>
      <path fill={fill} fillRule="evenodd" d={MARK_PATH} />
    </svg>
  );
}
