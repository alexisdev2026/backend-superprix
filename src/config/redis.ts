import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

// Client applicatif (cache, blacklist JWT, refresh tokens).
// Redis reste optionnel en dev : les erreurs sont silencieuses.
export const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 0,
  lazyConnect: true,
  enableOfflineQueue: false,
});

redis.on("error", () => {});

// Options de connexion pour BullMQ (Queue/Worker).
// BullMQ crée ses propres connexions et exige maxRetriesPerRequest: null.
// Les URL "rediss://" (Upstash) activent TLS.
const url = new URL(REDIS_URL);

export const bullConnection = {
  host:     url.hostname,
  port:     Number(url.port || 6379),
  username: url.username ? decodeURIComponent(url.username) : undefined,
  password: url.password ? decodeURIComponent(url.password) : undefined,
  tls:      url.protocol === "rediss:" ? {} : undefined,
  maxRetriesPerRequest: null,
};
