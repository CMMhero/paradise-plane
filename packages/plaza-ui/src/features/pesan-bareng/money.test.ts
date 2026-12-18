import { describe, expect, test } from "vite-plus/test";
import { digitsOnly, groupDigits, parseRupiah } from "./money";

describe("rupiah input", () => {
  test("keeps digits only", () => {
    expect(digitsOnly("Rp 12.500,-")).toBe("12500");
    expect(parseRupiah("12.500")).toBe(12_500);
    expect(parseRupiah(" 7 000 ")).toBe(7000);
  });
  test("empty and junk are zero, never NaN", () => {
    expect(parseRupiah("")).toBe(0);
    expect(parseRupiah("abc")).toBe(0);
  });
  test("a decimal point is a thousands dot, not a fraction", () => {
    expect(parseRupiah("1.5")).toBe(15);
  });
  test("caps the length", () => {
    expect(parseRupiah("12345678901234")).toBe(123_456_789);
  });
  test("groups thousands for display", () => {
    expect(groupDigits("1250000")).toBe("1.250.000");
    expect(groupDigits("0012")).toBe("12");
    expect(groupDigits("")).toBe("");
  });
});
