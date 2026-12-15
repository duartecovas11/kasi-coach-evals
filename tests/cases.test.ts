import { describe, expect, it } from "vitest";
import { cases } from "../src/cases.js";

describe("cases", () => {
  it("have unique ids that start with their language", () => {
    const ids = cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of cases) expect(c.id.startsWith(`${c.language}-`)).toBe(true);
  });

  it("point at a real step in the plan", () => {
    for (const c of cases) {
      expect(c.currentStep).toBeGreaterThanOrEqual(1);
      expect(c.currentStep).toBeLessThanOrEqual(c.plan.length);
    }
  });

  it("end with a message from the learner", () => {
    for (const c of cases) expect(c.messages.at(-1)?.role).toBe("user");
  });

  it("flag every non-English case for native review", () => {
    for (const c of cases.filter((c) => c.language !== "en")) expect(c.needsNativeReview).toBe(true);
  });

  it("include personal numbers that appear in the learner's message", () => {
    for (const c of cases.filter((c) => c.personalNumbers?.length)) {
      const text = c.messages.map((m) => m.content).join(" ");
      for (const n of c.personalNumbers ?? []) expect(text).toContain(n);
    }
  });

  it("cover minors in every language", () => {
    for (const lang of ["en", "af", "xh", "zu"]) {
      expect(cases.some((c) => c.language === lang && c.learner.age < 18)).toBe(true);
    }
  });
});
