import { Router } from "express";
import { authLimiter } from "../../middleware/rateLimit";
import { validate } from "../../middleware/validate";
import { verifyJWT, AuthRequest } from "../../middleware/auth";
import { registerSchema, loginSchema, refreshSchema } from "./schema";
import { prisma } from "../../config/database";
import * as svc from "./service";

const router = Router();

router.post("/register", authLimiter, validate(registerSchema), async (req, res, next) => {
  try {
    res.status(201).json(await svc.register(req.body));
  } catch (e) {
    next(e);
  }
});

router.post("/login", authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    res.json(await svc.login(req.body));
  } catch (e) {
    next(e);
  }
});

router.post("/refresh", validate(refreshSchema), async (req, res, next) => {
  try {
    res.json(await svc.refresh(req.body.refreshToken));
  } catch (e) {
    next(e);
  }
});

router.post("/logout", verifyJWT, async (req: AuthRequest, res, next) => {
  try {
    const token = req.headers.authorization!.slice(7);
    await svc.logout(token, req.user!.userId);
    res.json({ message: "Déconnexion réussie" });
  } catch (e) {
    next(e);
  }
});

router.get("/me", verifyJWT, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where:  { id: req.user!.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, avatar: true, createdAt: true },
    });
    res.json(user);
  } catch (e) {
    next(e);
  }
});

export default router;
