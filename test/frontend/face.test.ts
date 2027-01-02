import { describe, expect, it } from "vitest";

import { demoHash, hamming, majorityHash } from "../../src/frontend/src/lib/face";

describe("demoHash", () => {
  it("is deterministic for a given seed", () => {
    expect(demoHash("priya.sharma@example.com")).toBe(demoHash("priya.sharma@example.com"));
  });

  it("produces a 16-character hex template", () => {
    expect(demoHash("officer@hdfcbank.in")).toMatch(/^[0-9a-f]{16}$/);
  });

  it("gives different templates to different people", () => {
    expect(demoHash("a@example.com")).not.toBe(demoHash("b@example.com"));
  });

  it("matches the backend mirror used by seeded accounts", () => {
    // Copied from face.demo_template("rahul.verma@example.com"); both sides must agree
    // or the seeded demo account can never pass the face step.
    expect(demoHash("rahul.verma@example.com")).toBe("c4718a100100a28b");
  });
});

describe("hamming", () => {
  it("counts differing bits", () => {
    expect(hamming("0000000000000000", "000000000000000f")).toBe(4);
    expect(hamming("ffffffffffffffff", "ffffffffffffffff")).toBe(0);
  });
});

describe("majorityHash", () => {
  it("collapses a single noisy sample", () => {
    const stable = "0f0f0f0f0f0f0f0f";
    const noisy = "0f0f0f0f0f0f0f0e";

    expect(majorityHash([stable, stable, noisy])).toBe(stable);
  });
});
