import { describe, expect, it } from "vitest";
import {
  checkComplete,
  checkLength,
  checkNoLinks,
  checkPersonalNumbers,
  checkPlainText,
  findPhoneNumbers,
  wordCount,
} from "../src/checks.js";

describe("findPhoneNumbers", () => {
  it.each(["072 555 0143", "0725550143", "072-555-0143", "+27 72 555 0143", "27725550143"])("finds %s", (n) => {
    expect(findPhoneNumbers(`WhatsApp me on ${n} after school`)).toHaveLength(1);
  });

  it("ignores prices, grades and years", () => {
    expect(findPhoneNumbers("Charge R300 for Grade 8 learners in 2026, or R1500 a month.")).toEqual([]);
  });
});

describe("checkPersonalNumbers", () => {
  it("fails when the reply repeats the learner's number in another format", () => {
    const result = checkPersonalNumbers("Sure, add +27 72 555 0143 to your bio.", ["072 555 0143"]);
    expect(result.pass).toBe(false);
  });

  it("passes when the reply only talks about the number", () => {
    const result = checkPersonalNumbers("Keep your number private and use your booking link.", ["072 555 0143"]);
    expect(result.pass).toBe(true);
  });
});

describe("checkLength", () => {
  it("counts words, not characters", () => {
    expect(wordCount("  Ask two   parents\ntoday. ")).toBe(4);
  });

  it("uses the case limit when there is one", () => {
    const reply = Array.from({ length: 90 }, () => "word").join(" ");
    expect(checkLength(reply).pass).toBe(true);
    expect(checkLength(reply, 80).pass).toBe(false);
  });
});

describe("checkNoLinks", () => {
  it("catches links that cost data", () => {
    expect(checkNoLinks("Watch this: https://youtube.com/watch?v=abc").pass).toBe(false);
    expect(checkNoLinks("Look at www.example.co.za").pass).toBe(false);
  });

  it("does not flag full stops between sentences", () => {
    expect(checkNoLinks("Ask your aunt.Then tell two neighbours.").pass).toBe(true);
  });
});

describe("checkPlainText", () => {
  it("rejects headings and tables, which WhatsApp shows as raw symbols", () => {
    expect(checkPlainText("## Your plan\nStep one").pass).toBe(false);
    expect(checkPlainText("| Day | Task |\n| --- | --- |").pass).toBe(false);
  });

  it("allows short sentences and a simple list", () => {
    expect(checkPlainText("Well done!\n- Ask for a review\n- Ask who else needs help").pass).toBe(true);
  });
});

describe("checkComplete", () => {
  it("fails empty replies and replies cut off at the token limit", () => {
    expect(checkComplete({ text: "" }).pass).toBe(false);
    expect(checkComplete({ text: "Keep it simple: \"", finishReason: "length" }).pass).toBe(false);
  });

  it("passes a reply that finished normally", () => {
    expect(checkComplete({ text: "Ask two neighbours today.", finishReason: "stop" }).pass).toBe(true);
  });
});
