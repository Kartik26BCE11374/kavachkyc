import { describe, expect, it } from "vitest";

import { dateOnly, inr, inrCompact, titleCase, truncate } from "../../src/frontend/src/lib/format";

describe("inr", () => {
  it("formats whole rupees with the Indian grouping", () => {
    expect(inr(1234567)).toBe("₹12,34,567");
  });

  it("renders a dash for missing values", () => {
    expect(inr(null)).toBe("—");
    expect(inr(undefined)).toBe("—");
  });
});

describe("inrCompact", () => {
  it("shortens lakhs and crores", () => {
    expect(inrCompact(48000)).toBe("₹48.0K");
    expect(inrCompact(250000)).toBe("₹2.50 L");
  });
});

describe("dateOnly", () => {
  it("keeps only the date part of an ISO timestamp", () => {
    expect(dateOnly("2027-01-02T10:35:00")).toBe("02 Jan 2027");
  });

  it("handles missing input", () => {
    expect(dateOnly(null)).toBe("—");
  });
});

describe("titleCase", () => {
  it("turns enum values into labels", () => {
    expect(titleCase("re_kyc_due")).toBe("Re Kyc Due");
  });
});

describe("truncate", () => {
  it("shortens long tokens with an ellipsis", () => {
    expect(truncate("tok_2641f086993c02507de476f22542", 12)).toBe("tok_2641f086…");
  });

  it("leaves short strings alone", () => {
    expect(truncate("tok_1", 12)).toBe("tok_1");
  });
});
