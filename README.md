# RAGOfGold 🥇

### A Retrieval-Augmented Generation (RAG) chatbot with Redis-powered Semantic Caching

RAGOfGold is an AI-powered chatbot designed to answer questions about gold using Retrieval-Augmented Generation (RAG). It combines document retrieval, locally generated embeddings, and LLM-based response generation with a Redis-powered semantic caching layer.

The semantic cache recognizes questions with similar meanings, even when they are phrased differently. Instead of repeating the retrieval and LLM generation pipeline for every paraphrased question, RAGOfGold can reuse a previously generated answer when a sufficiently similar query is found.

The goal is to reduce redundant computation, improve response speed, and make RAG applications more efficient.

---

## ✨ Key Features

- **Retrieval-Augmented Generation:** Retrieves relevant document chunks before generating answers.
- **Semantic Caching:** Finds previously answered questions using vector similarity rather than exact text matching.
- **Local Embeddings:** Generates 384-dimensional embeddings locally using `all-MiniLM-L6-v2`.
- **Redis Vector Search:** Stores and retrieves cached questions and answers using Redis Stack.
- **Similarity Threshold:** Configurable threshold to determine whether a cached answer is relevant enough to reuse.
- **Contradiction Detection:** Prevents certain opposing queries, such as increasing vs. falling or buying vs. selling, from incorrectly sharing cached answers.
- **Fresh Information Bypass:** Bypasses the semantic cache for queries detected as requiring current information.
- **Cache Expiration:** Automatically expires cached entries using a configurable TTL.
- **Evaluation Suite:** Measures cache accuracy, precision, recall, F1 score, similarity, and lookup latency.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | Backend server |
| Socket.IO | Real-time chatbot communication |
| LangChain | Document processing and retrieval |
| Hugging Face Transformers | Local embedding generation |
| `Xenova/all-MiniLM-L6-v2` | Sentence embedding model |
| Redis Stack | Semantic cache storage and vector search |
| OpenRouter | LLM inference API |
| OpenAI SDK | API client for OpenRouter |
| Docker | Redis Stack deployment |

---

## 🧠 How It Works

RAGOfGold uses two main paths: a cache-hit path and a cache-miss path.

1. The user sends a question through the chatbot.
2. The backend checks whether the question requires fresh information. If so, it bypasses the cache.
3. Otherwise, the question is converted into a vector using the local embedding model.
4. Redis performs a vector similarity search to find the closest cached question.
5. The similarity score is compared against the configured threshold.
6. Contradictory questions are rejected by an additional rule-based safeguard.
7. If a valid cache hit is found, the stored answer is returned directly.
8. If there is a cache miss, the normal RAG pipeline retrieves relevant document chunks and sends the context to the LLM.
9. The generated answer is returned and saved in Redis for future queries.

### System Architecture

The application consists of four main components:

- **Node.js + Socket.IO:** Handles incoming user questions and responses.
- **Local Embedding Model:** Converts questions into 384-dimensional vectors.
- **Redis Stack:** Performs semantic vector searches and stores cached answers.
- **RAG Pipeline:** Retrieves relevant documents and generates answers through OpenRouter.

#### Request Flow

    USER QUESTION
          |
          v
    NODE.JS + SOCKET.IO
          |
          v
    FRESH INFORMATION CHECK
          |
          +------ Requires fresh information? ------+
          |                                          |
          | Yes                                      | No
          v                                          v
      RAG PIPELINE                           LOCAL EMBEDDINGS
          |                                          |
          |                                          v
          |                                   REDIS VECTOR SEARCH
          |                                          |
          |                                          v
          |                                   CONTRADICTION CHECK
          |                                          |
          |                                          v
          |                                   SIMILARITY THRESHOLD
          |                                          |
          |                              +-----------+-----------+
          |                              |                       |
          |                           CACHE HIT              CACHE MISS
          |                              |                       |
          |                              v                       |
          |                       RETURN CACHED ANSWER           |
          |                                                      |
          +----------------------+-------------------------------+
                                 |
                                 v
                         DOCUMENT RETRIEVER
                                 |
                                 v
                         RELEVANT DOCUMENTS
                                 |
                                 v
                           OPENROUTER LLM
                                 |
                                 v
                          GENERATED ANSWER
                                 |
                                 v
                         SAVE TO REDIS CACHE
                                 |
                                 v
                         SOCKET.IO RESPONSE
                                 |
                                 v
                                USER

### Cache Lookup Logic

The semantic cache uses cosine similarity to determine whether two
questions are sufficiently related.

Redis returns a cosine distance for the nearest cached vector.

The similarity score is calculated as:

**Similarity Score = 1 - Cosine Distance**

For example:

- Cosine Distance: 0.15
- Similarity Score: 1 - 0.15 = 0.85
- Configured Threshold: 0.70

Since 0.85 is greater than 0.70, the query qualifies for a
similarity-based cache hit, provided it passes the contradiction check.
Current configuration:

| Parameter | Value |
|---|---:|
| Embedding model | `all-MiniLM-L6-v2` |
| Embedding dimensions | 384 |
| Vector search | Redis HNSW |
| Distance metric | Cosine |
| Similarity threshold | 0.70 |
| Cache TTL | 86400 seconds (24 hours) |

A similarity score above the configured threshold is not sufficient by itself: the contradiction safeguard is also checked before accepting a cache hit.

---

## 📊 Semantic Cache Evaluation

RAGOfGold includes a dedicated evaluation script to test whether the semantic cache correctly identifies similar and dissimilar questions.

Run the evaluation using:

```bash
npm run test:cache
```

### Latest Evaluation Results

<details>
<summary><strong>Performance metrics</strong></summary>

| Metric | Result |
|---|---:|
| Accuracy | 100.00% |
| Precision | 100.00% |
| Recall | 100.00% |
| F1 Score | 100.00% |
| Average positive similarity | 0.8484 |
| Average negative similarity | 0.5729 |
| Average query lookup time | 4.42 ms |
| Tests passed | 12/12 |
| Tests failed | 0/12 |

</details>

### Confusion Matrix

| | Predicted HIT | Predicted MISS |
|---|---:|---:|
| Actual HIT | 6 | 0 |
| Actual MISS | 0 | 6 |

### Evaluation Coverage

**Positive test cases:**
- Gold price questions with different wording.
- CPU overheating.
- Semantic caching.
- Redis usage.
- Retrieval-Augmented Generation.
- Document chunk overlap.

**Negative test cases:**
- Increasing vs. falling gold prices.
- Buying vs. selling gold.
- Redis vs. MongoDB.
- CPU cache memory vs. semantic caching.
- Model training vs. inference.
- Cosine similarity vs. Euclidean distance.

### Evaluation Screenshots

![Semantic cache performance metrics](docs/images/semantic-cache-metrics.png)
![Semantic cache evaluation report](docs/images/semantic-cache-evaluation.png)


> **Note:** These metrics represent a 12-case development evaluation dataset. They demonstrate the current implementation's performance on the selected cases, not guaranteed accuracy across all real-world queries. Larger and more diverse evaluations are needed for production assessment.

---

## ⚙️ Run Locally

### 1. Prerequisites

Make sure you have installed:

- Node.js (preferably a current LTS release)
- npm
- Docker Desktop
- Git

### 2. Clone the Repository

```bash
git clone https://github.com/malhotraarshdeepsingh/RAGOfGold.git

cd RAGOfGold
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root.

```env
# Redis Configuration
REDIS_URL=redis://localhost:6379

# Semantic Cache Configuration
SEMANTIC_CACHE_THRESHOLD=0.70
SEMANTIC_CACHE_TTL=86400

# OpenRouter Configuration
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=your_openrouter_model
```

**Environment variable descriptions:**

| Variable | Description |
|---|---|
| `REDIS_URL` | Redis server connection URL |
| `SEMANTIC_CACHE_THRESHOLD` | Minimum similarity required for a cache hit |
| `SEMANTIC_CACHE_TTL` | Cache entry expiration time in seconds |
| `OPENROUTER_API_KEY` | API key used to access OpenRouter |
| `OPENROUTER_MODEL` | Model identifier configured for your OpenRouter integration |

Use the exact OpenRouter variable names expected by your application code. If your `index.js` currently uses different names, update the example accordingly.

**Important:** Never commit your `.env` file or expose API keys publicly.

Add this to `.gitignore`:

```gitignore
.env
node_modules/
.cache/
```

### 5. Start Redis Stack Using Docker

RAGOfGold uses Redis Stack because it requires Redis vector search capabilities.

Run:

```bash
docker run -d \
  --name ragofgold-redis \
  -p 6379:6379 \
  -p 8001:8001 \
  -v ragofgold-redis-data:/data \
  redis/redis-stack:latest
```

This command:

- Starts a Redis Stack container.
- Exposes Redis on port `6379`.
- Exposes the Redis Stack web interface on port `8001`.
- Persists Redis data using a Docker volume.

Verify that Redis is running:

```bash
docker ps
```

Test the Redis connection:

```bash
docker exec -it ragofgold-redis redis-cli PING
```

Expected output:

```text
PONG
```

If the container already exists, start it with:

```bash
docker start ragofgold-redis
```

### 6. Start the Application

Run the backend:

```bash
node index.js
```

If your `package.json` defines a start script, you can alternatively use:

```bash
npm start
```

The application runs on the configured server port (currently `3000` in the development setup).

### 7. Run the Evaluation Suite

In another terminal:

```bash
npm run test:cache
```

This executes the semantic cache evaluation against your Redis instance.

---

## 🗂️ Project Structure

```text
RAGOfGold/
│
├── .cache/
│   └── transformers/          # Locally cached embedding model files
│
├── data.json                  # Gold-related source data
│
├── embeddings.js              # Shared local embedding instance
├── retriever.js               # Document loading, splitting and retrieval
├── cache.js                   # Redis connection and semantic cache logic
├── index.js                   # Express, Socket.IO and RAG integration
│
├── test-cache-evaluation.js    # Semantic cache evaluation suite
│
├── docs/
│   └── images/
│       ├── semantic-cache-evaluation.webp
│       └── semantic-cache-metrics.png
│
├── .env                       # Local environment configuration
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

*The structure above describes the main project files; adjust it if your repository contains additional modules or directories.*

---

## 🔍 Redis Semantic Cache Implementation

The cache uses Redis hashes to store each cached question, its generated answer, and its embedding vector.

### Redis Index Configuration

| Property | Configuration |
|---|---|
| Index name | `ragofgold_cache_idx` |
| Key prefix | `ragofgold:cache:` |
| Storage type | HASH |
| Vector algorithm | HNSW |
| Vector type | FLOAT32 |
| Vector dimensions | 384 |
| Distance metric | COSINE |

### Cache Entry Lifecycle

1. A question is converted into a 384-dimensional embedding.
2. The question, answer, embedding, and creation timestamp are stored in Redis.
3. Redis assigns the cache entry a unique key.
4. The entry receives a configurable expiration time.
5. Future questions are embedded and compared against cached vectors.
6. The closest matching entry is checked for contradictions and similarity threshold eligibility.

---

## 🚀 Future Improvements

- Expand the evaluation dataset with hundreds of positive and negative query pairs.
- Implement more advanced contradiction and intent detection.
- Add cache analytics and a monitoring dashboard.
- Benchmark cached vs. uncached RAG response times and token consumption.
- Explore cache invalidation strategies when source documents change.
- Add concurrent request handling and duplicate cache-write prevention.
- Experiment with adaptive similarity thresholds.
- Add automated integration and load testing.

---

## 👨‍💻 Author

**Arshdeep Singh Malhotra**

- GitHub: [@malhotraarshdeepsingh](https://github.com/malhotraarshdeepsingh)
- LinkedIn: [Arshdeep Singh Malhotra](https://www.linkedin.com/in/arshdeep-singh-malhotra-421ba327b/)

---

## 📜 License

Add your chosen open-source license here. If no license has been selected, the repository remains under the default copyright terms.
