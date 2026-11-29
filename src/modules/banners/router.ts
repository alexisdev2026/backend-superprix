import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

const router = Router();

const bannerSchema = z.object({
  type:     z.string().min(1),
  bg:       z.string().min(1),
  title:    z.string().min(1),
  subtitle: z.string().optional(),
  ctaLabel: z.string().optional(),
  link:     z.string().min(1),
  emoji:    z.string().optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  active:   z.boolean().default(true),
  order:    z.number().int().default(0),
});

// GET /api/banners — list actives (public), optionnel ?type=TICKER|HERO|...
router.get("/", async (req, res, next) => {
  try {
    const type = typeof req.query.type === "string" ? req.query.type : undefined;
    const banners = await prisma.banner.findMany({
      where:   { active: true, ...(type ? { type } : {}) },
      orderBy: { order: "asc" },
    });
    res.json({ data: banners });
  } catch (e) {
    next(e);
  }
});

// GET /api/banners/all — list toutes (ADMIN)
router.get(
  "/all",
  verifyJWT,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      const banners = await prisma.banner.findMany({
        orderBy: { order: "asc" },
      });
      res.json({ data: banners });
    } catch (e) {
      next(e);
    }
  }
);

// POST /api/banners — créer (ADMIN)
router.post(
  "/",
  verifyJWT,
  requireRole("ADMIN"),
  validate(bannerSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const banner = await prisma.banner.create({ data: req.body });
      res.status(201).json(banner);
    } catch (e) {
      next(e);
    }
  }
);

// PUT /api/banners/:id — modifier (ADMIN)
router.put(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  validate(bannerSchema.partial()),
  async (req: AuthRequest, res, next) => {
    try {
      const banner = await prisma.banner.findUnique({ where: { id: req.params.id } });
      if (!banner) throw new AppError("Bannière introuvable", "NOT_FOUND", 404);

      const updated = await prisma.banner.update({
        where: { id: req.params.id },
        data:  req.body,
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/banners/:id — supprimer (ADMIN)
router.delete(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const banner = await prisma.banner.findUnique({ where: { id: req.params.id } });
      if (!banner) throw new AppError("Bannière introuvable", "NOT_FOUND", 404);

      await prisma.banner.delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
);

export default router;
