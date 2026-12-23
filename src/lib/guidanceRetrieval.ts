import { embedText } from "./embeddings";
import { queryWindows } from "./chunker";
import { searchRulesByEmbedding } from "./vectorStore";
import { searchKnowledgeByEmbedding } from "./knowledge";
import { Guidance, Hit, excerptLabel, mergeHits, orderGuidance } from "./guidance";

export const RULE_LIMIT = 5;
export const EXCERPT_LIMIT = 5;
// Atlas normalizes cosine to [0,1] where 0.5 means "unrelated"; excerpts must clear a real bar.
export const EXCERPT_MIN_SCORE = 0.6;

/**
 * The retrieval step of the pipeline. The input is split into sentences and each one is
 * embedded and searched separately against both the user's rules and their uploaded
 * style guides. Results are merged so every rule or excerpt appears once, ranked by its
 * best match. Returns rules first, then excerpts (the order used to number them in the prompt).
 */
export async function retrieveGuidance(text: string, userId: string): Promise<Guidance[]> {
  const windows = queryWindows(text);
  if (windows.length === 0) return [];

  const embeddings = await Promise.all(windows.map((w) => embedText(w)));

  const [ruleLists, excerptLists] = await Promise.all([
    Promise.all(embeddings.map((e) => searchRulesByEmbedding(e, userId, RULE_LIMIT))),
    Promise.all(embeddings.map((e) => searchKnowledgeByEmbedding(e, userId, 3, EXCERPT_MIN_SCORE)))
  ]);

  const rules = mergeHits(
    ruleLists.map((list) => list.map((s): Hit<Guidance> => ({
      key: s.rule.text,
      score: s.score,
      item: { kind: "rule", text: s.rule.text, content: s.rule.text, score: s.score }
    }))),
    RULE_LIMIT
  );

  const excerpts = mergeHits(
    excerptLists.map((list) => list.map((k): Hit<Guidance> => ({
      key: k.id,
      score: k.score,
      item: {
        kind: "excerpt",
        text: excerptLabel(k.source, k.text, k.heading),
        content: k.text,
        source: k.source,
        score: k.score
      }
    }))),
    EXCERPT_LIMIT
  );

  return orderGuidance([...rules, ...excerpts].map((h) => h.item));
}
