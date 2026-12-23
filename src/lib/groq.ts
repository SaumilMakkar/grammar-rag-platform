import Groq from "groq-sdk";
import { CorrectionResponse } from "@/types";
import { parseCorrection } from "./correctionParsing";
import { Guidance, formatGuidanceBlock, orderGuidance } from "./guidance";
import { languageInstruction } from "./languages";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";

function buildSystemPrompt(guidance: Guidance[], tone?: string, translateTo?: string, language?: string) {
  return `You are a precise writing assistant. Fix grammar, spelling, and clarity issues in the user's text.
${languageInstruction(language)}

${formatGuidanceBlock(guidance)}

${tone ? `Target tone: ${tone}.` : ""}
${translateTo ? `After correcting, also provide a translation into ${translateTo}.` : ""}

Respond ONLY as a JSON object matching exactly:
{
  "corrected": "the corrected text",
  "explanation": "1-2 sentence summary of what changed and why",
  "appliedRuleNumbers": [numbers of the rules or excerpts above that you actually applied, e.g. [1, 3]; use [] if none]${
    translateTo ? ',\n  "translated": "translated version of the corrected text"' : ""
  }
}`;
}

export async function correctText(
  text: string,
  guidance: Guidance[],
  tone?: string,
  translateTo?: string,
  language?: string
): Promise<CorrectionResponse> {
  // Numbering in the prompt follows this order, so answers are resolved against the same order.
  const ordered = orderGuidance(guidance);
  const system = buildSystemPrompt(ordered, tone, translateTo, language);

  // JSON mode makes malformed output rare; the retry covers the remainder
  // (including output that is valid JSON but missing the required fields).
  for (let attempt = 0; attempt < 2; attempt++) {
    const completion = await groq.chat.completions.create({
      model: MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: text }
      ]
    });

    const raw = completion.choices[0]?.message?.content ?? "";
    const result = parseCorrection(raw, ordered, !!translateTo);
    if (result) return result;
  }

  // Fallback: return the original text rather than crashing the request
  return {
    corrected: text,
    explanation: "Model returned an unparseable response; showing original text.",
    appliedRules: []
  };
}
function buildStreamingSystemPrompt(guidance: Guidance[], tone?: string, translateTo?: string, language?: string) {
  return `You are a precise writing assistant. Fix grammar, spelling, and clarity issues in the user's text.
${languageInstruction(language)}

${formatGuidanceBlock(guidance)}

${tone ? `Target tone: ${tone}.` : ""}
${translateTo ? `Also provide a translation into ${translateTo}, included in the metadata below.` : ""}

Output format (follow EXACTLY):
1. Write ONLY the corrected text — plain text, no quotes, no JSON, no preamble.
2. Then on its own line, write exactly: ===META===
3. Then a single JSON object (no markdown fences):
{
  "explanation": "1-2 sentence summary of what changed and why",
  "appliedRuleNumbers": [numbers of the rules or excerpts above that you actually applied, e.g. [1, 3]; use [] if none]${
    translateTo ? ',\n  "translated": "translated version of the corrected text"' : ""
  }
}`;
}

export interface RuleValidation {
  valid: boolean;
  reason?: string;
}

// Guards against garbage/irrelevant rule text before it's embedded and stored —
// a length or regex check can't tell "banana" from a real style rule, but the
// model can judge in one cheap call whether it reads as an actual writing instruction.
export async function validateRuleText(text: string): Promise<RuleValidation> {
  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 0,
    messages: [
      {
        role: "system",
        content: `You judge whether a piece of text is a meaningful writing/style rule — an instruction that could guide how someone writes (grammar, tone, terminology, formatting, phrasing, etc).

Reject text that is gibberish, random characters, a single unrelated word, a question, or unrelated to writing style.
Accept short but coherent instructions (e.g. "Use Oxford commas", "Avoid passive voice", "Keep sentences under 20 words").

Respond ONLY as JSON, no markdown fences, matching exactly:
{"valid": true or false, "reason": "one short sentence explaining why, only if invalid, else empty string"}`
      },
      { role: "user", content: text }
    ]
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const cleaned = raw.replace(/```json|```/g, "").trim();

  try {
    const parsed = JSON.parse(cleaned) as RuleValidation;
    return { valid: !!parsed.valid, reason: parsed.reason };
  } catch {
    // Fail open: if the model response is unparseable, don't block the user over our own bug
    return { valid: true };
  }
}

export async function streamCorrectText(
  text: string,
  guidance: Guidance[],
  tone?: string,
  translateTo?: string,
  language?: string
) {
  return groq.chat.completions.create({
    model: MODEL,
    temperature: 0.2,
    stream: true,
    messages: [
      { role: "system", content: buildStreamingSystemPrompt(orderGuidance(guidance), tone, translateTo, language) },
      { role: "user", content: text }
    ]
  });
}