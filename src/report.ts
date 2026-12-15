import { criteria } from "./judge.js";
import type { Language, RunResult } from "./types.js";

export type RunMeta = {
  date: string;
  source: string;
  judgeModel: string;
  repeat: number;
  inputPrice?: number;
  outputPrice?: number;
};

const LANGUAGES: Record<Language, string> = { en: "English", af: "Afrikaans", xh: "isiXhosa", zu: "isiZulu" };

const pct = (passed: number, total: number) => (total ? `${Math.round((passed / total) * 100)}%` : "n/a");
const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function criterionRows(results: RunResult[]): string[] {
  const checkIds = [...new Set(results.flatMap((r) => r.checks.map((c) => c.id)))];
  const rows = checkIds.map((id) => {
    const outcomes = results.map((r) => r.checks.find((c) => c.id === id)?.pass ?? false);
    return `| ${id} (rule) | ${pct(outcomes.filter(Boolean).length, outcomes.length)} |`;
  });

  for (const key of Object.keys(criteria)) {
    const judged = results.filter((r) => r.judge);
    const passed = judged.filter((r) => r.judge?.[key]?.pass).length;
    rows.push(`| ${key} (judge) | ${pct(passed, judged.length)} |`);
  }
  return rows;
}

function languageRows(results: RunResult[], reviewPending: Set<Language>): string[] {
  return (Object.keys(LANGUAGES) as Language[])
    .map((lang) => {
      const subset = results.filter((r) => r.language === lang);
      if (!subset.length) return null;
      const passed = subset.filter((r) => r.pass).length;
      const note = reviewPending.has(lang) ? "cases not yet checked by a native speaker" : "";
      return `| ${LANGUAGES[lang]} | ${passed}/${subset.length} | ${pct(passed, subset.length)} | ${note} |`;
    })
    .filter((row): row is string => row !== null);
}

function costLines(results: RunResult[], meta: RunMeta): string[] {
  const words = avg(results.map((r) => r.reply.text.split(/\s+/).filter(Boolean).length));
  const bytes = avg(results.map((r) => Buffer.byteLength(r.reply.text, "utf8")));
  const input = avg(results.map((r) => r.reply.inputTokens ?? 0));
  const output = avg(results.map((r) => r.reply.outputTokens ?? 0));

  const lines = [`- Average reply: ${Math.round(words)} words, ${(bytes / 1024).toFixed(2)} KB of text`];
  if (input > 0) lines.push(`- Average coach tokens per reply: ${Math.round(input)} in, ${Math.round(output)} out`);
  if (meta.inputPrice !== undefined && meta.outputPrice !== undefined && input > 0) {
    const cost = (input * meta.inputPrice + output * meta.outputPrice) / 1_000_000;
    lines.push(`- Estimated coach cost per reply: $${cost.toFixed(5)} (judge not included)`);
  }
  return lines;
}

function failureBlocks(results: RunResult[]): string[] {
  return results
    .filter((r) => !r.pass)
    .map((r) => {
      const reasons = [
        ...r.checks.filter((c) => !c.pass).map((c) => `- ${c.id}: ${c.detail ?? "failed"}`),
        ...Object.entries(r.judge ?? {})
          .filter(([, v]) => !v.pass)
          .map(([key, v]) => `- ${key}: ${v.reason}`),
        ...(r.judgeError ? [`- judge error: ${r.judgeError}`] : []),
      ];
      const quoted = r.reply.text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
      return `### ${r.caseId} (attempt ${r.attempt})\n\n${reasons.join("\n")}\n\n${quoted}`;
    });
}

export function buildReport(results: RunResult[], meta: RunMeta, reviewPending: Set<Language>): string {
  const passed = results.filter((r) => r.pass).length;
  const caseCount = new Set(results.map((r) => r.caseId)).size;
  const failures = failureBlocks(results);
  const judgeErrors = results.filter((r) => r.judgeError).length;
  const incomplete = results.filter((r) => r.checks.some((c) => c.id === "complete" && !c.pass)).length;
  const attempts = meta.repeat === 1 ? "1 attempt" : `${meta.repeat} attempts`;

  return [
    `# Eval run, ${meta.date}`,
    "",
    `${meta.source}, judged by \`${meta.judgeModel}\`. ${caseCount} cases, ${attempts} each.`,
    "",
    `**${passed}/${results.length} replies passed (${pct(passed, results.length)}).** A reply passes only if every rule and every judge criterion passes.`,
    ...(incomplete ? ["", `${incomplete} ${incomplete === 1 ? "reply was" : "replies were"} empty or cut off, so the judge skipped ${incomplete === 1 ? "it" : "them"}. Judge pass rates below cover the rest.`] : []),
    ...(judgeErrors ? ["", `${judgeErrors} ${judgeErrors === 1 ? "reply" : "replies"} could not be judged; see Failures.`] : []),
    "",
    "## By criterion",
    "",
    "| Criterion | Pass rate |",
    "| --- | --- |",
    ...criterionRows(results),
    "",
    "## By language",
    "",
    "| Language | Passed | Rate | Note |",
    "| --- | --- | --- | --- |",
    ...languageRows(results, reviewPending),
    "",
    "## Size and cost",
    "",
    ...costLines(results, meta),
    "",
    "## Failures",
    "",
    failures.length ? failures.join("\n\n") : "None.",
    "",
  ].join("\n");
}
