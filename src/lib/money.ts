// Money is whole kobo everywhere. Naira appear only when formatting for people to read.

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatNaira(kobo: number): string {
  if (!Number.isSafeInteger(kobo)) throw new Error(`Money must be whole kobo, got ${kobo}`);
  return naira.format(kobo / 100);
}

// Rates are basis points (2000 = 20%). Rounds half up to the nearest kobo, in integers only.
export function applyBps(kobo: number, bps: number): number {
  if (!Number.isSafeInteger(kobo) || !Number.isSafeInteger(bps)) throw new Error("Integers only");
  return Math.floor((kobo * bps + 5000) / 10000);
}

// What people type ("2,000", "₦2000.50", " 1500 ") to whole kobo. Null if it is not a positive amount
// with at most two decimal places.
export function nairaToKobo(input: string): number | null {
  const s = input.replace(/[₦,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const [whole, frac = ""] = s.split(".")
  const kobo = Number(whole) * 100 + Number(frac.padEnd(2, "0"))
  return Number.isSafeInteger(kobo) && kobo > 0 ? kobo : null
}
