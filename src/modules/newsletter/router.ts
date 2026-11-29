import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { verifyJWT, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

const router = Router();

const emailSchema = z.object({
  email: z.string().email("Adresse e-mail invalide"),
});

const paginationSchema = z.object({
  page:  z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().optional().default(20),
});

// ─── POST /api/newsletter/subscribe (public) ──────────────────────────────────

router.post("/subscribe", validate(emailSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body as { email: string };

    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email },
    });

    if (existing) {
      if (existing.active) {
        res.status(200).json({ message: "Vous êtes déjà inscrit" });
        return;
      }
      await prisma.newsletterSubscriber.update({
        where: { email },
        data:  { active: true },
      });
      res.status(200).json({ message: "Inscription réactivée" });
      return;
    }

    await prisma.newsletterSubscriber.create({ data: { email } });
    res.status(201).json({ message: "Inscription réussie" });
  } catch (e) {
    next(e);
  }
});

// ─── POST /api/newsletter/unsubscribe (public) ───────────────────────────────

router.post("/unsubscribe", validate(emailSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body as { email: string };

    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email },
    });

    if (!existing) {
      throw new AppError("Adresse e-mail introuvable", "NOT_FOUND", 404);
    }

    await prisma.newsletterSubscriber.update({
      where: { email },
      data:  { active: false },
    });

    res.status(200).json({ message: "Désinscription effectuée" });
  } catch (e) {
    next(e);
  }
});

// ─── Handler partagé : liste abonnés actifs paginée ──────────────────────────
// Utilisé par GET /api/newsletter/ (ADMIN) et GET /api/admin/newsletter (admin/router.ts)

export async function listSubscribersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(parsed.error.errors[0].message, "VALIDATION_ERROR", 400);
    }
    const { page, limit } = parsed.data;

    const [data, total] = await Promise.all([
      prisma.newsletterSubscriber.findMany({
        where:   { active: true },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.newsletterSubscriber.count({ where: { active: true } }),
    ]);

    res.json({
      data,
      meta: { total, page, pages: Math.ceil(total / limit), limit },
    });
  } catch (e) {
    next(e);
  }
}

// ─── GET /api/newsletter (ADMIN) ─────────────────────────────────────────────

router.get("/", verifyJWT, requireRole("ADMIN"), listSubscribersHandler);

export default router;
