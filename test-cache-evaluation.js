
import {
  initializeCache,
  findSimilarQuestion,
  saveToCache,
  clearCache,
} from "./cache.js";

// Each test has one known cached question and one candidate question.
// expectedHit: true  = the questions should match.
// expectedHit: false = the questions should NOT match.

const testCases = [
  // Positive tests: same meaning, different wording
  {
    category: "Positive",
    expectedHit: true,
    cached: "Why are gold prices increasing?",
    query: "What causes the price of gold to rise?",
  },
  {
    category: "Positive",
    expectedHit: true,
    cached: "What causes a CPU to overheat?",
    query: "Why does a computer processor become too hot?",
  },
  {
    category: "Positive",
    expectedHit: true,
    cached: "What is semantic caching?",
    query: "Can you explain how a semantic cache works?",
  },
  {
    category: "Positive",
    expectedHit: true,
    cached: "What is Redis used for?",
    query: "Explain the main purpose of Redis.",
  },
  {
    category: "Positive",
    expectedHit: true,
    cached: "What is retrieval augmented generation?",
    query: "Explain how RAG works in AI applications.",
  },
  {
    category: "Positive",
    expectedHit: true,
    cached: "Why do we use overlapping chunks when splitting documents?",
    query: "What is the purpose of chunk overlap in text splitting?",
  },

  // Negative tests: related words, but different meaning or intent
  {
    category: "Negative",
    expectedHit: false,
    cached: "Why are gold prices increasing?",
    query: "Why are gold prices falling?",
  },
  {
    category: "Negative",
    expectedHit: false,
    cached: "How can I buy gold?",
    query: "How can I sell gold?",
  },
  {
    category: "Negative",
    expectedHit: false,
    cached: "What is Redis?",
    query: "What is MongoDB?",
  },
  {
    category: "Negative",
    expectedHit: false,
    cached: "How does CPU cache memory work?",
    query: "How does semantic caching work in a RAG application?",
  },
  {
    category: "Negative",
    expectedHit: false,
    cached: "How do I train a machine learning model?",
    query: "How do I run inference using a trained model?",
  },
  {
    category: "Negative",
    expectedHit: false,
    cached: "What is cosine similarity?",
    query: "What is Euclidean distance?",
  },
];

const results = [];

function calculateMetrics(rows) {
  let truePositive = 0;
  let falsePositive = 0;
  let trueNegative = 0;
  let falseNegative = 0;

  for (const row of rows) {
    if (row.expectedHit && row.actualHit) truePositive++;
    else if (!row.expectedHit && row.actualHit) falsePositive++;
    else if (!row.expectedHit && !row.actualHit) trueNegative++;
    else falseNegative++;
  }

  const total = rows.length;
  const accuracy = (truePositive + trueNegative) / total;
  const precision =
    truePositive + falsePositive === 0
      ? 0
      : truePositive / (truePositive + falsePositive);
  const recall =
    truePositive + falseNegative === 0
      ? 0
      : truePositive / (truePositive + falseNegative);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);

  return {
    truePositive,
    falsePositive,
    trueNegative,
    falseNegative,
    accuracy,
    precision,
    recall,
    f1,
  };
}

async function runEvaluation() {
  console.log("\n======================================");
  console.log("   RAGOfGold Semantic Cache Evaluation");
  console.log("======================================\n");

  console.log(
    `Configured threshold: ${process.env.SEMANTIC_CACHE_THRESHOLD ?? "0.90 (default)"}`
  );
  console.log(`Total test cases: ${testCases.length}\n`);

  await initializeCache();

  for (let i = 0; i < testCases.length; i++) {
    const test = testCases[i];

    // Isolate this test from every other test.
    await clearCache();

    console.log(`\nTest ${i + 1}/${testCases.length} — ${test.category}`);
    console.log(`Cached: "${test.cached}"`);
    console.log(`Query:  "${test.query}"`);

    await saveToCache(
      test.cached,
      `Evaluation answer for: ${test.cached}`
    );

    const start = performance.now();
    const match = await findSimilarQuestion(test.query);
    const duration = performance.now() - start;

    const actualHit = Boolean(match?.hit);
    const passed = actualHit === test.expectedHit;

    const row = {
      test: i + 1,
      category: test.category,
      expectedHit: test.expectedHit,
      actualHit,
      similarity: match?.similarity ?? null,
      durationMs: duration,
      passed,
    };

    results.push(row);

    console.log(`Expected: ${test.expectedHit ? "HIT" : "MISS"}`);
    console.log(`Actual:   ${actualHit ? "HIT" : "MISS"}`);
    console.log(
      `Similarity: ${
        match?.similarity != null
          ? match.similarity.toFixed(4)
          : "N/A"
      }`
    );
    console.log(`Time: ${duration.toFixed(2)} ms`);
    console.log(passed ? "PASS" : "FAIL");
  }

  const metrics = calculateMetrics(results);

  const averageDuration =
    results.reduce((sum, row) => sum + row.durationMs, 0) /
    results.length;

  const positiveResults = results.filter(
    (row) => row.expectedHit && row.similarity !== null
  );

  const negativeResults = results.filter(
    (row) => !row.expectedHit && row.similarity !== null
  );

  const averageSimilarity = (rows) =>
    rows.length === 0
      ? 0
      : rows.reduce((sum, row) => sum + row.similarity, 0) /
        rows.length;

  console.log("\n\n======================================");
  console.log("             FINAL REPORT");
  console.log("======================================");

  console.table(
    results.map((row) => ({
      Test: row.test,
      Type: row.category,
      Expected: row.expectedHit ? "HIT" : "MISS",
      Actual: row.actualHit ? "HIT" : "MISS",
      Similarity:
        row.similarity === null ? "N/A" : row.similarity.toFixed(4),
      "Time (ms)": row.durationMs.toFixed(2),
      Result: row.passed ? "PASS" : "FAIL",
    }))
  );

  console.log("\nConfusion Matrix:");
  console.table({
    "True Positives": metrics.truePositive,
    "False Positives": metrics.falsePositive,
    "True Negatives": metrics.trueNegative,
    "False Negatives": metrics.falseNegative,
  });

  console.log("\nPerformance Metrics:");
  console.log(`Accuracy:  ${(metrics.accuracy * 100).toFixed(2)}%`);
  console.log(`Precision: ${(metrics.precision * 100).toFixed(2)}%`);
  console.log(`Recall:    ${(metrics.recall * 100).toFixed(2)}%`);
  console.log(`F1 Score:  ${(metrics.f1 * 100).toFixed(2)}%`);

  console.log("\nSimilarity Analysis:");
  console.log(
    `Average positive similarity: ${averageSimilarity(positiveResults).toFixed(4)}`
  );
  console.log(
    `Average negative similarity: ${averageSimilarity(negativeResults).toFixed(4)}`
  );

  console.log("\nLatency:");
  console.log(`Average query time: ${averageDuration.toFixed(2)} ms`);

  const passedCount = results.filter((row) => row.passed).length;

  console.log("\n======================================");
  console.log(`Tests passed: ${passedCount}/${results.length}`);
  console.log(`Tests failed: ${results.length - passedCount}/${results.length}`);
  console.log("======================================\n");
}

runEvaluation().catch((error) => {
  console.error("\nEvaluation failed:", error);
  process.exitCode = 1;
});
