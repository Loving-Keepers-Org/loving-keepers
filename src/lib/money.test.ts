import { describe, expect, it } from "vitest";
import { applyBps, formatNaira, nairaToKobo } from "./money";

describe("formatNaira", () => {
  it("formats whole kobo as naira", () => {
    expect(formatNaira(1_000_000)).toBe("₦10,000");
    expect(formatNaira(20_000_000)).toBe("₦200,000");
    expect(formatNaira(150)).toBe("₦1.5");
  });
  it("refuses fractional kobo", () => {
    expect(() => formatNaira(10.5)).toThrow();
  });
});

describe("applyBps", () => {
  it("matches the PRD acceptance figures", () => {
    expect(applyBps(1_000_000, 2000)).toBe(200_000); // 20% of ₦10,000
    expect(applyBps(1_000_000, 300)).toBe(30_000); // 3% fee
    expect(applyBps(20_000_000, 1500)).toBe(3_000_000); // 15% of ₦200,000
    expect(applyBps(1_000_000, 2500)).toBe(250_000); // 25% cancellation share
  });
  it("rounds half a kobo up", () => {
    expect(applyBps(150, 300)).toBe(5); // 4.5 kobo
  });
});

describe("nairaToKobo", () => {
  it("reads what people type", () => {
    expect(nairaToKobo("2,000")).toBe(200000)
    expect(nairaToKobo("₦2000.5")).toBe(200050)
    expect(nairaToKobo(" 1500 ")).toBe(150000)
    expect(nairaToKobo("0.01")).toBe(1)
  })
  it("refuses anything else", () => {
    for (const bad of ["", "0", "-5", "abc", "1.234", "1e5", "12.3.4"]) expect(nairaToKobo(bad)).toBeNull()
  })
  it("never goes through floating point", () => {
    expect(nairaToKobo("0.29")).toBe(29)
    expect(nairaToKobo("1234567.89")).toBe(123456789)
  })
})
