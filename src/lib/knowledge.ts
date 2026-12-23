import { getKnowledgeCollection } from "./db";
import { embedText } from "./embeddings";
import { chunkSections } from "./chunker";
import { MAX_CHUNKS_PER_USER, MAX_DOCUMENT_CHARS } from "./knowledgeLimits";

export const KNOWLEDGE_INDEX = "knowledge_vector_index";
export { MAX_DOCUMENT_CHARS, MAX_CHUNKS_PER_USER };

export interface KnowledgeHit {
  id: string;
  source: string;
  heading?: string;
  text: string;
  score: number;
}

export interface KnowledgeSource {
  source: string;
  libraryId?: string; // present for guides enabled from the built-in library
  chunks: number;
  createdAt: Date;
}

export class KnowledgeLimitError extends Error {}

/**
 * Chunk, embed and store a document. Re-uploading the same source name replaces it,
 * so editing a style guide and uploading it again never leaves stale chunks behind.
 */
export async function ingestDocument(
  userId: string,
  source: string,
  text: string,
  libraryId?: string // set when the document comes from the built-in guide library
): Promise<{ chunks: number }> {
  const chunks = chunkSections(text);
  if (chunks.length === 0) throw new KnowledgeLimitError("The document has no text to index.");

  const collection = await getKnowledgeCollection();
  const others = await collection.countDocuments({ userId, source: { $ne: source } });
  if (others + chunks.length > MAX_CHUNKS_PER_USER) {
    throw new KnowledgeLimitError(
      `Over the limit of ${MAX_CHUNKS_PER_USER} indexed chunks per account. Delete a document first.`
    );
  }

  // Embed everything before touching the DB so a failure midway can't wipe the old version.
  const createdAt = new Date();
  const docs = [];
  for (let i = 0; i < chunks.length; i++) {
    // The heading is embedded with the body (it carries the topic) and also stored on its own for display.
    const { heading, body } = chunks[i];
    const full = heading ? `${heading}\n${body}` : body;
    docs.push({
      userId,
      source,
      ...(libraryId ? { libraryId } : {}),
      chunkIndex: i,
      heading,
      text: full,
      embedding: await embedText(full),
      createdAt
    });
  }

  await collection.deleteMany({ userId, source });
  await collection.insertMany(docs);
  return { chunks: docs.length };
}

export async function listSources(userId: string): Promise<KnowledgeSource[]> {
  const collection = await getKnowledgeCollection();
  const rows = await collection
    .aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: "$source",
          libraryId: { $first: "$libraryId" },
          chunks: { $sum: 1 },
          createdAt: { $max: "$createdAt" }
        }
      },
      { $sort: { createdAt: -1 } }
    ])
    .toArray();
  return rows.map((r) => ({
    source: r._id as string,
    libraryId: r.libraryId as string | undefined,
    chunks: r.chunks as number,
    createdAt: r.createdAt as Date
  }));
}

export async function deleteLibraryGuide(userId: string, libraryId: string): Promise<number> {
  const collection = await getKnowledgeCollection();
  const result = await collection.deleteMany({ userId, libraryId });
  return result.deletedCount;
}

export async function deleteSource(userId: string, source: string): Promise<number> {
  const collection = await getKnowledgeCollection();
  const result = await collection.deleteMany({ userId, source });
  return result.deletedCount;
}

export async function searchKnowledgeByEmbedding(
  queryEmbedding: number[],
  userId: string,
  topK = 3,
  minScore = 0.6
): Promise<KnowledgeHit[]> {
  const collection = await getKnowledgeCollection();
  const results = await collection
    .aggregate([
      {
        $vectorSearch: {
          index: KNOWLEDGE_INDEX,
          path: "embedding",
          queryVector: queryEmbedding,
          numCandidates: 150,
          limit: topK,
          filter: { userId: { $eq: userId } }
        }
      },
      { $project: { text: 1, source: 1, heading: 1, score: { $meta: "vectorSearchScore" } } }
    ])
    .toArray();

  return results
    .filter((r) => r.score >= minScore)
    .map((r) => ({
      id: String(r._id),
      source: r.source as string,
      heading: r.heading as string | undefined,
      text: r.text as string,
      score: r.score as number
    }));
}
