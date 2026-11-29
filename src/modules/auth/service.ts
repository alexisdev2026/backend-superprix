import bcrypt from "bcryptjs";
import { prisma } from "../../config/database";
import { redis } from "../../config/redis";
import { signAccess, signRefresh, verifyRefresh } from "../../utils/jwt";
import { AppError } from "../../middleware/errorHandler";
import { z } from "zod";
import { registerSchema, loginSchema } from "./schema";

export async function register(data: z.infer<typeof registerSchema>) {
  const orConditions: Array<{ email: string } | { phone: string }> = [];
  if (data.email) orConditions.push({ email: data.email });
  if (data.phone) orConditions.push({ phone: data.phone });

  const existing = await prisma.user.findFirst({ where: { OR: orConditions } });
  if (existing) throw new AppError("Compte déjà existant", "ALREADY_EXISTS", 409);

  const passwordHash = await bcrypt.hash(data.password, 12);
  const user = await prisma.user.create({
    data: { name: data.name, email: data.email, phone: data.phone, passwordHash, role: "USER" },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });

  const tokens = issueTokens(user.id, user.role);
  await storeRefresh(user.id, tokens.refreshToken);
  return { user, ...tokens };
}

export async function login(data: z.infer<typeof loginSchema>) {
  const orConditions: Array<{ email: string } | { phone: string }> = [];
  if (data.email) orConditions.push({ email: data.email });
  if (data.phone) orConditions.push({ phone: data.phone });

  const user = await prisma.user.findFirst({ where: { OR: orConditions } });
  if (!user || !user.isActive) throw new AppError("Identifiants invalides", "INVALID_CREDENTIALS", 401);

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) throw new AppError("Identifiants invalides", "INVALID_CREDENTIALS", 401);

  const tokens = issueTokens(user.id, user.role);
  await storeRefresh(user.id, tokens.refreshToken);
  return {
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role },
    ...tokens,
  };
}

export async function refresh(refreshToken: string) {
  try {
    const payload = verifyRefresh(refreshToken);
    // Redis optionnel : si indisponible, on accepte le token JWT directement
    const stored = await redis.get(`refresh:${payload.userId}`).catch(() => null);
    if (stored !== null && stored !== refreshToken) {
      throw new AppError("Token de rafraîchissement invalide", "INVALID_TOKEN", 401);
    }
    const tokens = issueTokens(payload.userId, payload.role);
    await storeRefresh(payload.userId, tokens.refreshToken);
    return tokens;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("Token de rafraîchissement invalide", "INVALID_TOKEN", 401);
  }
}

export async function logout(accessToken: string, userId: string) {
  // Redis optionnel : blacklist ignorée si Redis indisponible
  await redis.set(`blacklist:${accessToken}`, "1", "EX", 15 * 60).catch(() => {});
  await redis.del(`refresh:${userId}`).catch(() => {});
}

function issueTokens(userId: string, role: string) {
  return {
    accessToken:  signAccess({ userId, role }),
    refreshToken: signRefresh({ userId, role }),
  };
}

async function storeRefresh(userId: string, token: string) {
  await redis.set(`refresh:${userId}`, token, "EX", 7 * 24 * 3600).catch(() => {});
}
