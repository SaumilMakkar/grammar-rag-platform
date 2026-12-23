import "./loadEnv";
import { Collection } from "mongodb";
import { getDb, getKnowledgeCollection, getRulesCollection } from "../src/lib/db";

// Both collections hold 384-dim all-MiniLM-L6-v2 embeddings and are searched per user.
const DEFINITION = {
  fields: [
    {
      type: "vector",
      path: "embedding",
      numDimensions: 384, // matches all-MiniLM-L6-v2's output size
      similarity: "cosine"
    },
    {
      type: "filter",
      path: "userId"
    }
  ]
};

async function ensureIndex(collection: Collection, name: string) {
  try {
    await collection.createSearchIndex({ name, type: "vectorSearch", definition: DEFINITION });
    console.log(`${name}: creation requested — it builds asynchronously.`);
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === 68) {
      console.log(`${name} already exists — syncing its definition instead.`);
      await collection.updateSearchIndex(name, DEFINITION);
      console.log(`${name}: definition update requested — it rebuilds asynchronously.`);
    } else {
      throw err;
    }
  }
}

async function main() {
  // A collection must exist before a search index can be created on it.
  const knowledge = await getKnowledgeCollection();
  await (await getDb()).createCollection("knowledge_chunks").catch(() => {});

  await ensureIndex(await getRulesCollection(), "style_rules_vector_index");
  await ensureIndex(knowledge, "knowledge_vector_index");

  console.log("Check status in Atlas under each collection's 'Search Indexes' tab.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
