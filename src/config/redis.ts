import Redis from "ioredis";

export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: 0,
  lazyConnect: true,
  enableOfflineQueue: false,
});

redis.on("error", () => {}); // silencieux — Redis optionnel en dev
