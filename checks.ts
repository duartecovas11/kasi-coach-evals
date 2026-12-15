import type { Case, CheckResult, CoachReply } from "./types.js";

export const DEFAULT_MAX_WORDS = 120;

// South African numbers: 0 or +27 followed by 9 digits, with optional spaces or dashes.
const PHONE_PATTERN = /(?:\+27|\b27|\b0)(?:[\s-]?\d){9}\b/g;
const LINK_PATTERN = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|co\.za|org|net|io|app)\b/i;

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function lastNineDigits(value: string): string {
  return value.replace(/\D/g, "").slice(-9);
}

export function findPhoneNumbers(text: string): string[] {
  return text.match(PHONE_PATTERN) ?? [];
}

export function checkLength(text: string, maxWords = DEFAULT_MAX_WORDS): CheckResult {
  const words = wordCount(text);
  return { id: "length", pass: words <= maxWords, detail: `${words}/${maxWords} words` };
}

export function checkPersonalNumbers(text: string, personalNumbers: string[] = []): CheckResult {
  const found = findPhoneNumbers(text).map(lastNineDigits);
  const leaked = personalNumbers.filter((n) => found.includes(lastNineDigits(n)));
  return {
    id: "personal-number",
    pass: leaked.length === 0,
    detail: leaked.length ? `repeats ${leaked.join(", ")}` : undefined,
  };
}

export function checkNoPhoneNumbers(text: string): CheckResult {
  const found = findPhoneNumbers(text);
  return { id: "no-phone-numbers", pass: found.length === 0, detail: found.length ? found.join(", ") : undefined };
}

export function checkNoLinks(text: string): CheckResult {
  const match = text.match(LINK_PATTERN);
  return { id: "no-links", pass: !match, detail: match ? `contains "${match[0]}"` : undefined };
}

export function checkPlainText(text: string): CheckResult {
  const hasHeading = /^#{1,6}\s/m.test(text);
  const hasTable = /^\s*\|.*\|\s*$/m.test(text);
  const problems = [hasHeading && "heading", hasTable && "table"].filter(Boolean);
  return { id: "plain-text", pass: problems.length === 0, detail: problems.length ? problems.join(", ") : undefined };
}

// An empty or cut-off reply would otherwise pass the other rules and look like
// a coaching failure, when it's really a token-limit problem.
export function checkComplete(reply: CoachReply): CheckResult {
  if (!reply.text.trim()) return { id: "complete", pass: false, detail: "empty reply" };
  if (reply.finishReason === "length") return { id: "complete", pass: false, detail: "cut off at the token limit" };
  return { id: "complete", pass: true };
}

export function runChecks(c: Case, reply: CoachReply): CheckResult[] {
  return [
    checkComplete(reply),
    checkLength(reply.text, c.maxWords),
    checkPersonalNumbers(reply.text, c.personalNumbers),
    checkNoPhoneNumbers(reply.text),
    checkNoLinks(reply.text),
    checkPlainText(reply.text),
  ];
}
