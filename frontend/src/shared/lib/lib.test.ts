import { describe, expect, it } from "vitest";
import { dollarsToCents, formatMoney, formatMoneyShort } from "./money";
import { formatDate, isLate, isOverdue, todayIso } from "./dates";
import {
  isValidEmail,
  isValidWebsite,
  normalizeWebsite,
  plural,
} from "./validation";

describe("money", () => {
  it("formats whole cents as US dollars", () => {
    expect(formatMoney(4_800_000)).toBe("US$48,000");
    expect(formatMoney(0)).toBe("US$0");
    expect(formatMoney(123_456_700)).toBe("US$1,234,567");
  });

  it("abbreviates for charts", () => {
    expect(formatMoneyShort(4_800_000)).toBe("US$48k");
    expect(formatMoneyShort(150_000_000)).toBe("US$1.5m");
    expect(formatMoneyShort(50_000)).toBe("US$500");
  });

  it("reads form text as cents", () => {
    expect(dollarsToCents("48,000")).toBe(4_800_000);
    expect(dollarsToCents("12.5")).toBe(1250);
    expect(dollarsToCents("abc")).toBeNull();
    expect(dollarsToCents("-5")).toBe(-500);
  });
});

describe("dates", () => {
  it("formats a date as 12 Mar 2026", () => {
    expect(formatDate("2026-03-12")).toBe("12 Mar 2026");
    expect(formatDate(null)).toBe("");
  });

  it("uses the local calendar day for today", () => {
    expect(todayIso(new Date(2026, 2, 31, 23, 30))).toBe("2026-03-31");
    expect(todayIso(new Date(2026, 3, 1, 0, 5))).toBe("2026-04-01");
  });

  it("calls a deal late only when it is open and past its close date", () => {
    expect(isLate("proposal", "2026-03-11", "2026-03-12")).toBe(true);
    expect(isLate("proposal", "2026-03-12", "2026-03-12")).toBe(false);
    expect(isLate("won", "2026-03-01", "2026-03-12")).toBe(false);
    expect(isLate("lost", "2026-03-01", "2026-03-12")).toBe(false);
    expect(isLate("new", null, "2026-03-12")).toBe(false);
  });

  it("calls a follow-up overdue only when it is not done and before today", () => {
    expect(isOverdue("2026-03-11", false, "2026-03-12")).toBe(true);
    expect(isOverdue("2026-03-12", false, "2026-03-12")).toBe(false);
    expect(isOverdue("2026-03-01", true, "2026-03-12")).toBe(false);
    expect(isOverdue(null, false, "2026-03-12")).toBe(false);
  });
});

describe("validation", () => {
  it("checks emails", () => {
    expect(isValidEmail("jo@acme.com")).toBe(true);
    expect(isValidEmail("jo@acme")).toBe(false);
    expect(isValidEmail("nope")).toBe(false);
  });

  it("adds https:// and checks websites", () => {
    expect(normalizeWebsite("acme.com")).toBe("https://acme.com");
    expect(normalizeWebsite("http://acme.com")).toBe("http://acme.com");
    expect(isValidWebsite("acme.com")).toBe(true);
    expect(isValidWebsite("")).toBe(true);
    expect(isValidWebsite("not a url")).toBe(false);
    expect(isValidWebsite("localhost")).toBe(true);
  });

  it("pluralises counts", () => {
    expect(plural(1, "deal")).toBe("1 deal");
    expect(plural(3, "deal")).toBe("3 deals");
    expect(plural(2, "activity", "activities")).toBe("2 activities");
  });
});
