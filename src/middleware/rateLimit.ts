import rateLimit from "express-rate-limit";

const isDev = process.env.NODE_ENV !== "production";

export const globalLimiter = rateLimit({
  windowMs: 60_000,
  max: isDev ? 2000 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop de requêtes", code: "RATE_LIMITED", statusCode: 429 },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: isDev ? 100 : 5,
  message: { error: "Trop de tentatives", code: "RATE_LIMITED", statusCode: 429 },
});
