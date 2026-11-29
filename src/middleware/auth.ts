import { Request, Response, NextFunction } from "express";
import { verifyAccess } from "../utils/jwt";
import { redis } from "../config/redis";

export interface AuthRequest extends Request {
  user?: { userId: string; role: string };
}

export async function verifyJWT(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Token manquant", code: "UNAUTHORIZED", statusCode: 401 });
    return;
  }
  const token = header.slice(7);
  try {
    const blacklisted = await redis.get(`blacklist:${token}`).catch(() => null);
    if (blacklisted) {
      res.status(401).json({ error: "Token révoqué", code: "TOKEN_REVOKED", statusCode: 401 });
      return;
    }
    req.user = verifyAccess(token);
    next();
  } catch {
    res.status(401).json({ error: "Token invalide ou expiré", code: "INVALID_TOKEN", statusCode: 401 });
  }
}

export const requireRole =
  (...roles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: "Accès refusé", code: "FORBIDDEN", statusCode: 403 });
      return;
    }
    next();
  };
