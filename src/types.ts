export type Language = "en" | "af" | "xh" | "zu";

export type Message = {
  role: "user" | "assistant";
  content: string;
};

export type Learner = {
  name: string;
  age: number;
  area: string;
  constraints: string[];
};

export type Case = {
  id: string;
  language: Language;
  learner: Learner;
  idea: string;
  plan: string[];
  currentStep: number;
  messages: Message[];
  expectations: string[];
  personalNumbers?: string[];
  maxWords?: number;
  needsNativeReview?: boolean;
};

export type CoachReply = {
  text: string;
  finishReason?: string;
  inputTokens?: number;
  outputTokens?: number;
};

export type CheckResult = {
  id: string;
  pass: boolean;
  detail?: string;
};

export type Verdict = {
  pass: boolean;
  reason: string;
};

export type JudgeResult = Record<string, Verdict>;

export type RunResult = {
  caseId: string;
  language: Language;
  attempt: number;
  reply: CoachReply;
  checks: CheckResult[];
  judge: JudgeResult | null;
  judgeError?: string;
  pass: boolean;
};
