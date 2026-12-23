import { pipeline, Pipeline } from "@xenova/transformers";

// Runs fully locally — no API key, no network call per request.
// Model downloads once (~25MB) and is cached on first use.
//
// The *promise* is cached, not the finished model. Retrieval embeds several sentences
// concurrently, and on a cold start each of those calls would otherwise begin its own
// download/load of the same model files at the same time, racing on the cache directory.
let extractorPromise: Promise<Pipeline> | null = null;

function getExtractor(): Promise<Pipeline> {
  if (!extractorPromise) {
    extractorPromise = (pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2") as Promise<Pipeline>).catch((err) => {
      extractorPromise = null; // a failed load must not be remembered, or every later call fails too
      throw err;
    });
  }
  return extractorPromise;
}

export async function embedText(text: string): Promise<number[]> {
  const model = await getExtractor();
  const output = await model(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  // Vectors from all-MiniLM are already normalized, so dot product == cosine similarity
  return dot;
}
