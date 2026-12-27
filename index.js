import express from "express";
import { Server as socket } from "socket.io";
import http from "http";
import path from "path";
import OpenAI from "openai";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

import {
  initializeCache,
  findSimilarQuestion,
  saveToCache,
  redisClient,
} from "./cache.js";

import { getRetriever } from "./retriever.js";

// Load environment variables
dotenv.config();

// Directory configuration
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Express and Socket.IO setup
const app = express();
const server = http.createServer(app);
const io = new socket(server);

// OpenRouter configuration
const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
  defaultHeaders: {
    "HTTP-Referer": "http://localhost:3000",
    "X-OpenRouter-Title": "RAGOfGold",
  },
});

// Questions that require fresh information
function requiresFreshInformation(question) {
  const patterns = [
    /\blatest\b/i,
    /\bcurrently\b/i,
    /\bright now\b/i,
    /\btoday\b/i,
    /\bthis week\b/i,
    /\bthis month\b/i,
    /\bcurrent price\b/i,
    /\blive price\b/i,
    /\bcurrent rate\b/i,
    /\bnews\b/i,
    /\bbreaking\b/i,
    /\bup to date\b/i,
  ];

  return patterns.some((pattern) => pattern.test(question));
}

// Main application initialization
async function startServer() {
  // Initialize Redis cache
  try {
    await initializeCache();
    console.log("✅ Semantic cache ready.");
  } catch (error) {
    console.error(
      "⚠️ Redis initialization failed. Continuing without cache:",
      error.message
    );
  }

  // Initialize retriever
  console.log("⏳ Initializing retriever...");

  const retriever = await getRetriever();

  console.log("✅ Retriever ready.");

  // Serve frontend
  app.use(express.static(path.join(__dirname, "public")));

  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
  });

  // Socket.IO connection
  io.on("connection", (socket) => {
    console.log("A user connected");

    socket.on("message", async (data) => {
      const question = typeof data === "string" ? data.trim() : "";

      if (!question) {
        socket.emit("message", "Please enter a valid question.");
        return;
      }

      console.log("\n📩 Message received:", question);

      try {
        const bypassCache = requiresFreshInformation(question);

        // ==========================================
        // STEP 1: CHECK SEMANTIC CACHE
        // ==========================================

        if (!bypassCache && redisClient.isReady) {
          try {
            const cachedResult =
              await findSimilarQuestion(question);

            if (cachedResult) {
              console.log("⚡ SEMANTIC CACHE HIT");
              console.log(
                "Similarity:",
                cachedResult.similarity.toFixed(4)
              );

              socket.emit("message", cachedResult.answer);
              return;
            }

            console.log("❌ SEMANTIC CACHE MISS");
          } catch (cacheError) {
            console.error(
              "⚠️ Cache lookup failed:",
              cacheError.message
            );
          }
        } else if (bypassCache) {
          console.log("⏭️ Cache bypassed: fresh information required.");
        } else {
          console.log("⚠️ Redis unavailable. Skipping cache.");
        }

        // ==========================================
        // STEP 2: RUN EXISTING RAG RETRIEVER
        // ==========================================

        const context =
          await retriever.getRelevantDocuments(question);

        console.log("📚 Context retrieved:", context);

        const prompt = `
You are a helpful assistant. Use the following context to answer the user's question.

If the context does not provide enough information, say you don't know the answer.
Don't make up answers.
Don't share the context with the user.
Don't say anything about the context.
Answer the question based on the context provided in detail and in a friendly manner.

Context:
${context.map((doc) => doc.pageContent).join("\n\n")}

Context metadata:
${context.map((doc) => JSON.stringify(doc.metadata)).join("\n\n")}

User's Question:
${question}

Also include the source of the answer in the response.
Just share the blog link.
For example: "For more information, visit: [blog link]".
`;

        // ==========================================
        // STEP 3: GENERATE ANSWER USING OPENROUTER
        // ==========================================

        const response =
          await openai.chat.completions.create({
            model: process.env.OPENROUTER_MODEL,
            messages: [
              {
                role: "system",
                content: `You are a helpful assistant specializing in gold and silver.
Answer using the supplied information only.
If the information is insufficient, say you don't know.
Do not invent facts.
Include the relevant source blog links in your answer.`,
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            max_tokens: 3200,
            temperature: 0.2,
          });

        const reply =
          response.choices[0]?.message?.content?.trim();

        console.log("🤖 Generated reply:", reply);

        if (!reply) {
          console.error("Empty OpenRouter response:", {
            model: response.model,
            finishReason: response.choices[0]?.finish_reason,
          });

          socket.emit(
            "message",
            "The AI couldn't generate a response. Please try again."
          );

          return;
        }

        // ==========================================
        // STEP 4: SAVE ANSWER TO SEMANTIC CACHE
        // ==========================================

        if (!bypassCache && redisClient.isReady) {
          try {
            await saveToCache(question, reply);
            console.log("💾 Answer saved to semantic cache.");
          } catch (cacheError) {
            console.error(
              "⚠️ Could not save answer to cache:",
              cacheError.message
            );
          }
        } else if (bypassCache) {
          console.log("⏭️ Answer not cached: fresh information question.");
        }

        // ==========================================
        // STEP 5: SEND ANSWER TO FRONTEND
        // ==========================================

        socket.emit("message", reply);
        console.log("📤 Reply emitted to frontend.");

      } catch (error) {
        console.error("Chat error:", error);

        socket.emit(
          "message",
          "Sorry, something went wrong while processing your question."
        );
      }
    });

    socket.on("disconnect", () => {
      console.log("A user disconnected");
    });
  });

  // Start HTTP server after initialization
  server.listen(3000, () => {
    console.log("🚀 Server listening on port 3000");
  });
}

// Start application
startServer().catch((error) => {
  console.error("❌ Application startup failed:", error);
  process.exit(1);
});
