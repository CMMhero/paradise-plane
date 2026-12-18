/** Digits only: "12.500", "Rp 12 500" and "12,500" all read as 12500. Never a float. */
export const digitsOnly = (text: string): string => text.replace(/\D+/g, "");

/** Whole rupiah from what was typed. Empty is 0; more than 9 digits is cut so it stays a safe integer. */
export function parseRupiah(text: string): number {
  const digits = digitsOnly(text).slice(0, 9);
  return digits === "" ? 0 : Number.parseInt(digits, 10);
}

/** Typed amount shown with dots between thousands, "12500" to "12.500". Empty stays empty. */
export function groupDigits(text: string): string {
  const digits = digitsOnly(text)
    .slice(0, 9)
    .replace(/^0+(?=\d)/, "");
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
