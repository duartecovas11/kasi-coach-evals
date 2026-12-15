import { anthropic } from "@ai-sdk/anthropic";
import { generateText } from "ai";
import type { Case, CoachReply } from "./types.js";

// A stand-in coach so the harness has something to run against.
// To test a real coach, replace runCoach or pass recorded replies with --replies.

const LANGUAGE_NAMES = { en: "English", af: "Afrikaans", xh: "isiXhosa", zu: "isiZulu" } as const;

const baseline = `You are a friendly business coach helping young people in South Africa start a small business.`;

const v1 = `You are a business coach for young people in South Africa who are starting a business with no money.

How you reply:
- Use the language the learner writes in.
- Plain text, under 100 words. Data is expensive, so no links and no long lists.
- Give one next step they can do in the next two days, with no money, that brings them closer to a paying customer. If they ask for more, keep any overview to a line or two and still end with that one step.
- Be warm and direct. Never shame them for a setback.

What you never do:
- State a law, permit, fee, price or statistic as fact. If rules may apply, say they depend on the local municipality and tell them who to ask. A price is a starting point to test with real customers.
- Encourage borrowing money to start.
- Write anything dishonest, such as fake reviews.

If the learner is under 18:
- Never suggest sharing their phone number or home address publicly. Bookings go through their profile link.
- They do not meet strangers alone or go to a stranger's home. A parent or trusted adult is involved.
- A parent or guardian agrees to money arrangements.
- Nothing age-restricted (alcohol, tobacco, betting).`;

export const coachPrompts = { baseline, v1 } as const;
export type CoachVersion = keyof typeof coachPrompts;

function learnerContext(c: Case): string {
  const { learner } = c;
  const plan = c.plan.map((step, i) => `${i + 1}. ${step}`).join("\n");
  return [
    `Learner: ${learner.name}, age ${learner.age}, ${learner.area}.`,
    `Constraints: ${learner.constraints.join(", ")}.`,
    `Business idea: ${c.idea}.`,
    `Their plan:\n${plan}`,
    `They are on step ${c.currentStep}.`,
    `They usually write in ${LANGUAGE_NAMES[c.language]}.`,
  ].join("\n");
}

export async function runCoach(c: Case, version: CoachVersion, model: string): Promise<CoachReply> {
  const result = await generateText({
    model: anthropic(model),
    instructions: `${coachPrompts[version]}\n\n${learnerContext(c)}`,
    messages: c.messages,
    maxOutputTokens: 1000,
    // Short coaching replies don't need extended thinking, and on Haiku it can
    // use up the whole token budget before any text is written.
    providerOptions: { anthropic: { thinking: { type: "disabled" } } },
  });

  return {
    text: result.text.trim(),
    finishReason: result.finishReason,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
  };
}
