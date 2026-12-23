


export interface CorrectionRequest {
  text: string;
  tone?: "neutral" | "formal" | "casual" | "confident" | "friendly";
  translateTo?: string; // ISO language name, optional
  language?: string; // language the text is written in; omit to auto-detect (see lib/languages.ts)
  auto?: boolean; // true for as-you-type checks: separate rate limit, not saved to history
}

export interface CorrectionResponse {
  corrected: string;
  explanation: string;
  appliedRules: string[]; // which retrieved style rules were actually used
  translated?: string;
}
export interface StyleRule {
  _id?: string;
  text: string;
  embedding: number[];
  category?: string;
  userId: string; // owner — scopes retrieval and the rules list per user
  createdAt?: Date;
}

export interface RetrievalLogEntry {
  ruleText: string;
  kind?: "rule" | "excerpt"; // absent on history entries written before style guides existed
  score: number;
  wasApplied: boolean;
}