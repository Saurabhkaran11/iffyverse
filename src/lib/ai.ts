import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = "claude-opus-5-5";

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
export function anthropic() {
  client ??= new Anthropic();
  return client;
}

export const CREATION_KINDS = {
  story: "a short story (400–700 words) with a clear beginning, middle and end",
  character: "a character profile: name, appearance, personality, motivation, secrets, and a sample line of dialogue",
  world: "a worldbuilding entry: a place, its history, culture, rules and one striking detail",
  idea: "five distinct, specific creative ideas as a numbered list, each one or two sentences",
  poem: "an original poem (12–24 lines)",
} as const;

export type CreationKind = keyof typeof CREATION_KINDS;

export const SYSTEM_PROMPT = `You are the creative engine of iffyverse Studio, helping people build their own fictional universes.
Write vivid, original, specific prose. Stay consistent with the universe description and with any earlier entries you are given: reuse their names, places and facts rather than contradicting them.
Return only the requested piece in Markdown, starting with a short "# Title" line. No preamble, no closing remarks, no questions back to the user.
Keep content suitable for a general audience unless the universe description clearly sets a mature tone.`;
