
import {
  initializeCache,
  redisClient,
  CACHE_INDEX,
} from "./cache.js";

async function testCache() {
  try {
    console.log("Testing Redis connection...");

    await initializeCache();

    console.log("\nChecking vector index...");

    const indexInfo = await redisClient.ft.info(CACHE_INDEX);

    console.log("Index successfully verified!");
    console.log("Index attributes:");

    console.log(
      indexInfo.attributes.map((attribute) => ({
        identifier: attribute.identifier,
        attribute: attribute.attribute,
        type: attribute.type,
      }))
    );

  } catch (error) {
    console.error("Cache test failed:", error);
  } finally {
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  }
}

testCache();
