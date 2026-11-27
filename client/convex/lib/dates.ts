import { ConvexError } from "convex/values";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Today in UTC as YYYY-MM-DD. Loan dates are plain calendar dates with no time zone.
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isValidISODate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

// Both ends are inclusive: a loan that ends on the 10th blocks a loan that starts on the 10th.
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function assertValidNewRange(startDate: string, endDate: string) {
  if (!isValidISODate(startDate) || !isValidISODate(endDate)) {
    throw new ConvexError({ code: "BAD_REQUEST", message: "Dates must be valid and formatted YYYY-MM-DD." });
  }
  if (endDate < startDate) {
    throw new ConvexError({ code: "BAD_REQUEST", message: "The end date can't be before the start date." });
  }
  if (startDate < todayISO()) {
    throw new ConvexError({ code: "BAD_REQUEST", message: "The start date can't be in the past." });
  }
  if (daysBetween(startDate, endDate) > 60) {
    throw new ConvexError({ code: "BAD_REQUEST", message: "A loan can't be longer than 60 days." });
  }
}
