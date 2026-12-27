
import {
  initializeCache,
  findSimilarQuestion,
  saveToCache,
  getCacheStats,
  redisClient,
} from "./cache.js";

try {
  console.log("\n========== SEMANTIC CACHE TEST ==========\n");

  // Step 1: Initialize Redis
  await initializeCache();

  // Step 2: Save a question
  const question =
    "Why are gold prices increasing?";

  const answer =
    "Gold prices can increase due to inflation concerns, " +
    "geopolitical uncertainty, central bank purchases, " +
    "and changes in interest rates.";

  console.log("\n1. Saving question...");

  await saveToCache(question, answer);

  // Step 3: Exact match
  console.log("\n2. Testing exact match...");

  const exactMatch = await findSimilarQuestion(question);

  console.log("Exact match result:", exactMatch);

  // Step 4: Semantic match
  const similarQuestion =
    "What causes the price of gold to rise?";

  console.log("\n3. Testing semantic match...");

  const semanticMatch =
    await findSimilarQuestion(similarQuestion);

  console.log("Semantic match result:", semanticMatch);

  // Step 5: Test unrelated question
  console.log("\n4. Testing unrelated question...");

  const unrelated =
    await findSimilarQuestion(
      "How does a computer processor work?"
    );

  console.log("Unrelated question result:", unrelated);

  // Step 6: Statistics
  console.log("\n5. Cache statistics:");

  const stats = await getCacheStats();

  console.log(stats);

  console.log("\n========== TEST COMPLETED ==========");

} catch (error) {
  console.error("Cache test failed:", error);
} finally {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }
}
