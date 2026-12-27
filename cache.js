
import {
  createClient,
  SCHEMA_FIELD_TYPE,
  SCHEMA_VECTOR_FIELD_ALGORITHM,
} from "redis";

import dotenv from "dotenv";
import { randomUUID } from "crypto";
import { embeddings } from "./embeddings.js";

dotenv.config();

// Redis configuration
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

// Index configuration
export const CACHE_INDEX = "ragofgold_cache_idx";
export const CACHE_PREFIX = "ragofgold:cache:";
export const VECTOR_DIMENSION = 384;

// Cache configuration
const CACHE_THRESHOLD = Number(
  process.env.SEMANTIC_CACHE_THRESHOLD || 0.90
);

const CACHE_TTL = Number(
  process.env.SEMANTIC_CACHE_TTL || 86400
);

// Statistics keys
const STATS_HITS = "ragofgold:stats:hits";
const STATS_MISSES = "ragofgold:stats:misses";
const STATS_SAVES = "ragofgold:stats:saves";

// Redis client
export const redisClient = createClient({
  url: REDIS_URL,
});

redisClient.on("error", (error) => {
  console.error("Redis Client Error:", error);
});

// Connect to Redis
export async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  console.log("Connected to Redis successfully.");
}

// Convert embedding array to FLOAT32 binary buffer
function vectorToBuffer(vector) {
  if (vector.length !== VECTOR_DIMENSION) {
    throw new Error(
      `Invalid embedding dimensions: expected ${VECTOR_DIMENSION}, got ${vector.length}`
    );
  }

  const float32 = new Float32Array(vector);

  return Buffer.from(
    float32.buffer,
    float32.byteOffset,
    float32.byteLength
  );
}

// Create semantic cache index
export async function createSemanticCacheIndex() {
  try {
    await redisClient.ft.create(
      CACHE_INDEX,
      {
        question: {
          type: SCHEMA_FIELD_TYPE.TEXT,
        },

        answer: {
          type: SCHEMA_FIELD_TYPE.TEXT,
        },

        embedding: {
          type: SCHEMA_FIELD_TYPE.VECTOR,
          ALGORITHM: SCHEMA_VECTOR_FIELD_ALGORITHM.HNSW,
          TYPE: "FLOAT32",
          DIM: VECTOR_DIMENSION,
          DISTANCE_METRIC: "COSINE",
        },
      },
      {
        ON: "HASH",
        PREFIX: CACHE_PREFIX,
      }
    );

    console.log("Semantic cache vector index created.");
  } catch (error) {
    if (error.message?.includes("Index already exists")) {
      console.log("Semantic cache index already exists.");
      return;
    }

    throw error;
  }
}

// Initialize Redis and index
export async function initializeCache() {
  await connectRedis();
  await createSemanticCacheIndex();

  console.log("Semantic cache initialized.");
}

// Search for a semantically similar question
export async function findSimilarQuestion(question) {
  if (!question || !question.trim()) {
    throw new Error("Question cannot be empty.");
  }

  if (!redisClient.isReady) {
    throw new Error("Redis is not connected.");
  }

  // Generate query embedding using shared local model
  const queryVector = await embeddings.embedQuery(question);

  const queryBuffer = vectorToBuffer(queryVector);

  // Redis KNN vector search
  const searchQuery =
    "*=>[KNN 1 @embedding $query_vector AS distance]";

  const results = await redisClient.ft.search(
    CACHE_INDEX,
    searchQuery,
    {
      PARAMS: {
        query_vector: queryBuffer,
      },

      RETURN: ["question", "answer", "distance"],

      SORTBY: "distance",

      LIMIT: {
        from: 0,
        size: 1,
      },

      DIALECT: 2,
    }
  );

  // No cached questions available
  if (!results.documents || results.documents.length === 0) {
    await redisClient.incr(STATS_MISSES);
    return null;
  }

  const bestMatch = results.documents[0];

  const distance = Number(bestMatch.value.distance);

  // Cosine distance = 1 - cosine similarity
  const similarity = 1 - distance;

  console.log("🔍 Semantic cache match:", {
    question: bestMatch.value.question,
    similarity: similarity.toFixed(4),
  });

  // Check similarity threshold
  if (similarity < CACHE_THRESHOLD) {
    await redisClient.incr(STATS_MISSES);
    return null;
  }

  // Cache hit
  await redisClient.incr(STATS_HITS);

  return {
    hit: true,
    question: bestMatch.value.question,
    answer: bestMatch.value.answer,
    similarity,
    cacheKey: bestMatch.id,
  };
}

// Save question, answer and embedding
export async function saveToCache(question, answer) {
  if (!question || !question.trim()) {
    throw new Error("Question cannot be empty.");
  }

  if (!answer || !answer.trim()) {
    throw new Error("Answer cannot be empty.");
  }

  if (!redisClient.isReady) {
    throw new Error("Redis is not connected.");
  }

  // Generate embedding
  const vector = await embeddings.embedQuery(question);

  const vectorBuffer = vectorToBuffer(vector);

  // Generate unique cache ID
  const cacheId = `${CACHE_PREFIX}${randomUUID()}`;

  // Store hash in Redis
  await redisClient.hSet(cacheId, {
    question,
    answer,
    embedding: vectorBuffer,
    createdAt: Date.now().toString(),
  });

  // Set automatic expiration
  await redisClient.expire(cacheId, CACHE_TTL);

  await redisClient.incr(STATS_SAVES);

  console.log("💾 Semantic cache saved:", question);

  return cacheId;
}

// Get cache statistics
export async function getCacheStats() {
  if (!redisClient.isReady) {
    throw new Error("Redis is not connected.");
  }

  const hits = Number(
    (await redisClient.get(STATS_HITS)) || 0
  );

  const misses = Number(
    (await redisClient.get(STATS_MISSES)) || 0
  );

  const saves = Number(
    (await redisClient.get(STATS_SAVES)) || 0
  );

  const totalRequests = hits + misses;

  const hitRate =
    totalRequests > 0
      ? ((hits / totalRequests) * 100).toFixed(2)
      : "0.00";

  return {
    hits,
    misses,
    saves,
    totalRequests,
    hitRate: `${hitRate}%`,
  };
}

// Clear cached questions and answers
export async function clearCache() {
  if (!redisClient.isReady) {
    throw new Error("Redis is not connected.");
  }

  let deleted = 0;
  let batch = [];

  for await (const key of redisClient.scanIterator({
    MATCH: `${CACHE_PREFIX}*`,
    COUNT: 100,
  })) {
    batch.push(key);

    if (batch.length >= 100) {
      deleted += await redisClient.del(batch);
      batch = [];
    }
  }

  if (batch.length > 0) {
    deleted += await redisClient.del(batch);
  }

  // Reset statistics
  await redisClient.del([
    STATS_HITS,
    STATS_MISSES,
    STATS_SAVES,
  ]);

  console.log(`🧹 Cleared ${deleted} cached entries.`);

  return deleted;
}
