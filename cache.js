
import {
  createClient,
  SCHEMA_FIELD_TYPE,
  SCHEMA_VECTOR_FIELD_ALGORITHM,
} from "redis";

import dotenv from "dotenv";

dotenv.config();

// Redis configuration
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

// Semantic cache configuration
export const CACHE_INDEX = "ragofgold_cache_idx";
export const CACHE_PREFIX = "ragofgold:cache:";

// Xenova/all-MiniLM-L6-v2 produces 384-dimensional embeddings
export const VECTOR_DIMENSION = 384;

// Create Redis client
export const redisClient = createClient({
  url: REDIS_URL,
});

// Handle Redis connection errors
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

// Create semantic cache vector index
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

// Initialize Redis and semantic index
export async function initializeCache() {
  await connectRedis();
  await createSemanticCacheIndex();

  console.log("Semantic cache initialized.");
}
