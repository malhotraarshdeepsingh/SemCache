
import { embeddings } from "./embeddings.js";

console.log("Testing shared embedding model...");

const vector = await embeddings.embedQuery(
  "Why are gold prices increasing?"
);

console.log("Embedding generated successfully.");
console.log("Vector dimensions:", vector.length);
console.log("First five values:", vector.slice(0, 5));

if (vector.length !== 384) {
  throw new Error(`Expected 384 dimensions, got ${vector.length}`);
}

console.log("Embedding test passed!");
