import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

const router = Router();

const validateCouponSchema = z.object({
  code:     z.string().min(1),
  subtotal: z.number().positive(),
});

const couponSchema = z.object({
  code:      z.string().min(3).max(20).toUpperCase(),
  type:      z.enum(["PERCENT", "FIXED"]).default("PERCENT"),
  value:     z.number().int().positive(),
  minOrder:  z.number().int().default(0),
  maxUses:   z.number().int().positive().optional().nullable(),
  active:    z.boolean().default(true),
  expiresAt: z.string().datetime().optional().nullable(),
});

// POST /api/coupons/validate — valider un coupon (auth)
router.post(
  "/validate",
  verifyJWT,
  validate(validateCouponSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const { code, subtotal } = req.body;
      const coupon = await prisma.coupon.findFirst({
        where: {
          code,
          active: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      });
      if (!coupon) throw new AppError("Code invalide ou expiré", "INVALID_COUPON", 400);
      if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
        throw new AppError("Code épuisé", "COUPON_EXHAUSTED", 400);
      if (subtotal < coupon.minOrder)
        throw new AppError(`Commande minimum : ${coupon.minOrder} FCFA`, "BELOW_MINIMUM", 400);

      const discount =
        coupon.type === "PERCENT"
          ? Math.round(subtotal * coupon.value / 100)
          : coupon.value;

      res.json({
        valid:   true,
        coupon:  { code, type: coupon.type, value: coupon.value },
        discount,
      });
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/coupons — list coupons (VENDOR = ses coupons, ADMIN = tous)
router.get(
  "/",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;
      const page  = Number(req.query.page)  || 1;
      const limit = Number(req.query.limit) || 20;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let where: Record<string, any> = {};

      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);
        where = { vendorId: vendor.id };
      }

      const [data, total] = await Promise.all([
        prisma.coupon.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip:    (page - 1) * limit,
          take:    limit,
        }),
        prisma.coupon.count({ where }),
      ]);

      res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
    } catch (e) {
      next(e);
    }
  }
);

// POST /api/coupons — créer coupon (VENDOR ou ADMIN)
router.post(
  "/",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  validate(couponSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      const conflict = await prisma.coupon.findUnique({ where: { code: req.body.code } });
      if (conflict) throw new AppError("Ce code existe déjà", "CODE_CONFLICT", 409);

      let vendorId: string | null = null;
      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);
        vendorId = vendor.id;
      }

      const coupon = await prisma.coupon.create({
        data: { ...req.body, vendorId },
      });
      res.status(201).json(coupon);
    } catch (e) {
      next(e);
    }
  }
);

// PATCH /api/coupons/:id — modifier/toggle (VENDOR propriétaire ou ADMIN)
router.patch(
  "/:id",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  validate(couponSchema.partial()),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      const coupon = await prisma.coupon.findUnique({ where: { id: req.params.id } });
      if (!coupon) throw new AppError("Coupon introuvable", "NOT_FOUND", 404);

      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor || coupon.vendorId !== vendor.id)
          throw new AppError("Accès refusé à ce coupon", "FORBIDDEN", 403);
      }

      if (req.body.code && req.body.code !== coupon.code) {
        const conflict = await prisma.coupon.findUnique({ where: { code: req.body.code } });
        if (conflict) throw new AppError("Ce code existe déjà", "CODE_CONFLICT", 409);
      }

      const updated = await prisma.coupon.update({
        where: { id: req.params.id },
        data:  req.body,
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/coupons/:id — supprimer (VENDOR propriétaire ou ADMIN)
router.delete(
  "/:id",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      const coupon = await prisma.coupon.findUnique({ where: { id: req.params.id } });
      if (!coupon) throw new AppError("Coupon introuvable", "NOT_FOUND", 404);

      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor || coupon.vendorId !== vendor.id)
          throw new AppError("Accès refusé à ce coupon", "FORBIDDEN", 403);
      }

      await prisma.coupon.delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
);

export default router;
