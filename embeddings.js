
import path from "path";
import { fileURLToPath } from "url";
import { env } from "@xenova/transformers";
import { HuggingFaceTransformersEmbeddings } from
  "@langchain/community/embeddings/hf_transformers";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Keep the model cache in the project directory.
env.cacheDir = path.join(__dirname, ".cache", "transformers");
env.useFSCache = true;

// Shared embedding instance for the entire application.
export const embeddings = new HuggingFaceTransformersEmbeddings({
  model: "Xenova/all-MiniLM-L6-v2",
});
