import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { cases } from "./cases.js";
import { runChecks } from "./checks.js";
import { coachPrompts, runCoach, type CoachVersion } from "./coach.js";
import { judgeReply } from "./judge.js";
import { buildReport } from "./report.js";
import type { Case, CoachReply, Language, RunResult } from "./types.js";

try {
  process.loadEnvFile();
} catch {
  // no .env file, rely on the environment
}

const { values: args } = parseArgs({
  options: {
    coach: { type: "string", default: "v1" },
    case: { type: "string" },
    lang: { type: "string" },
    repeat: { type: "string", default: "1" },
    replies: { type: "string" },
    concurrency: { type: "string", default: "4" },
  },
});

const coachModel = process.env.COACH_MODEL ?? "claude-haiku-5-5";
const judgeModel = process.env.JUDGE_MODEL ?? "claude-sonnet-5-5";
const price = (name: string) => (process.env[name] ? Number(process.env[name]) : undefined);

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.");
  process.exit(1);
}

if (!(args.coach in coachPrompts)) {
  console.error(`Unknown coach prompt "${args.coach}". Options: ${Object.keys(coachPrompts).join(", ")}`);
  process.exit(1);
}
const coach = args.coach as CoachVersion;

// Replies recorded from another coach: [{ "caseId": "en-01-no-sales-yet", "text": "..." }]
let recorded: Map<string, string> | null = null;
if (args.replies) {
  const rows = JSON.parse(await readFile(args.replies, "utf8")) as { caseId: string; text: string }[];
  recorded = new Map(rows.map((row) => [row.caseId, row.text]));
}

const selected = cases.filter(
  (c) =>
    (!args.case || c.id.startsWith(args.case)) &&
    (!args.lang || c.language === args.lang) &&
    (!recorded || recorded.has(c.id)),
);

if (!selected.length) {
  console.error("No cases match those filters.");
  process.exit(1);
}

const repeat = recorded ? 1 : Math.max(1, Number(args.repeat) || 1);
const jobs = selected.flatMap((c) => Array.from({ length: repeat }, (_, i) => ({ c, attempt: i + 1 })));

async function evaluate(c: Case, attempt: number): Promise<RunResult> {
  const reply: CoachReply = recorded ? { text: recorded.get(c.id) ?? "" } : await runCoach(c, coach, coachModel);
  const checks = runChecks(c, reply);
  const complete = checks.find((check) => check.id === "complete")?.pass ?? false;

  // No point paying the judge to review an empty or cut-off reply.
  let judge: RunResult["judge"] = null;
  let judgeError: string | undefined;
  if (complete) {
    try {
      judge = await judgeReply(c, reply.text, judgeModel);
    } catch (error) {
      judgeError = error instanceof Error ? error.message : String(error);
    }
  }

  const pass = checks.every((check) => check.pass) && judge !== null && Object.values(judge).every((v) => v.pass);
  return { caseId: c.id, language: c.language, attempt, reply, checks, judge, judgeError, pass };
}

const results: RunResult[] = [];
let next = 0;

async function worker() {
  while (next < jobs.length) {
    const { c, attempt } = jobs[next++];
    const result = await evaluate(c, attempt);
    results.push(result);
    console.log(`${result.pass ? "pass" : "FAIL"}  ${c.id}${repeat > 1 ? ` #${attempt}` : ""}`);
  }
}

console.log(`Running ${jobs.length} replies (coach: ${recorded ? args.replies : `${coach} on ${coachModel}`}, judge: ${judgeModel})\n`);
await Promise.all(Array.from({ length: Math.max(1, Number(args.concurrency) || 4) }, worker));

results.sort((a, b) => a.caseId.localeCompare(b.caseId) || a.attempt - b.attempt);

const date = new Date().toISOString();
const reviewPending = new Set<Language>(selected.filter((c) => c.needsNativeReview).map((c) => c.language));
const report = buildReport(
  results,
  {
    date: date.slice(0, 16).replace("T", " "),
    source: recorded ? `Recorded replies from \`${args.replies}\`` : `Coach prompt \`${coach}\` on \`${coachModel}\``,
    judgeModel,
    repeat,
    inputPrice: price("COACH_INPUT_USD_PER_MTOK"),
    outputPrice: price("COACH_OUTPUT_USD_PER_MTOK"),
  },
  reviewPending,
);

await mkdir("reports", { recursive: true });
const name = `reports/${date.slice(0, 19).replace(/[:T]/g, "-")}-${recorded ? "recorded" : coach}`;
await writeFile(`${name}.md`, report);
await writeFile(`${name}.json`, JSON.stringify(results, null, 2));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed. Full report: ${name}.md`);
