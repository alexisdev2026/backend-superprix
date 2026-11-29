import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { createReviewSchema } from "./schema";

const router = Router();

const replySchema = z.object({
  reply: z.string().min(1).max(500),
});

// GET /api/reviews/product/:productId — avis d'un produit (public)
router.get("/product/:productId", async (req, res, next) => {
  try {
    const page  = Number(req.query.page)  || 1;
    const limit = Number(req.query.limit) || 20;

    const [data, total] = await Promise.all([
      prisma.review.findMany({
        where:   { productId: req.params.productId },
        include: { user: { select: { name: true, avatar: true } } },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.review.count({ where: { productId: req.params.productId } }),
    ]);

    res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
  } catch (e) {
    next(e);
  }
});

// POST /api/reviews — créer avis (USER auth)
router.post(
  "/",
  verifyJWT,
  validate(createReviewSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const existing = await prisma.review.findFirst({
        where: { userId: req.user!.userId, productId: req.body.productId },
      });
      if (existing)
        throw new AppError("Avis déjà soumis pour ce produit", "ALREADY_EXISTS", 409);

      const review = await prisma.review.create({
        data:    { ...req.body, userId: req.user!.userId },
        include: { user: { select: { name: true, avatar: true } } },
      });

      // Mettre à jour avgRating et reviewCount du produit
      const { _avg, _count } = await prisma.review.aggregate({
        where:  { productId: req.body.productId },
        _avg:   { rating: true },
        _count: { rating: true },
      });
      await prisma.product.update({
        where: { id: req.body.productId },
        data:  {
          avgRating:   Math.round((_avg.rating ?? 0) * 10) / 10,
          reviewCount: _count.rating,
        },
      });

      res.status(201).json(review);
    } catch (e) {
      next(e);
    }
  }
);

// PATCH /api/reviews/:id/reply — répondre à un avis (VENDOR)
router.patch(
  "/:id/reply",
  verifyJWT,
  requireRole("VENDOR"),
  validate(replySchema),
  async (req: AuthRequest, res, next) => {
    try {
      const review = await prisma.review.findUnique({
        where:   { id: req.params.id },
        include: { product: { select: { vendorId: true } } },
      });
      if (!review) throw new AppError("Avis introuvable", "NOT_FOUND", 404);

      // Vérifier que le vendeur est bien le propriétaire du produit
      const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.userId } });
      if (!vendor || review.product.vendorId !== vendor.id)
        throw new AppError("Accès refusé à cet avis", "FORBIDDEN", 403);

      const updated = await prisma.review.update({
        where: { id: req.params.id },
        data:  { reply: req.body.reply },
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/reviews/:id — supprimer (ADMIN)
router.delete(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const review = await prisma.review.findUnique({ where: { id: req.params.id } });
      if (!review) throw new AppError("Avis introuvable", "NOT_FOUND", 404);

      await prisma.review.delete({ where: { id: req.params.id } });

      // Recalculer les stats du produit après suppression
      const { _avg, _count } = await prisma.review.aggregate({
        where:  { productId: review.productId },
        _avg:   { rating: true },
        _count: { rating: true },
      });
      await prisma.product.update({
        where: { id: review.productId },
        data:  {
          avgRating:   Math.round((_avg.rating ?? 0) * 10) / 10,
          reviewCount: _count.rating,
        },
      });

      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
);

export default router;
