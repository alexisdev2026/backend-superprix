import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { registerVendorSchema } from "./schema";

const router = Router();

const updateShopSchema = z.object({
  shopName:    z.string().min(2).optional(),
  description: z.string().optional(),
  category:    z.string().optional(),
  city:        z.string().optional(),
});

// POST /api/vendors/register — candidature vendeur (auth)
router.post(
  "/register",
  verifyJWT,
  validate(registerVendorSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const existing = await prisma.vendor.findUnique({
        where: { userId: req.user!.userId },
      });
      if (existing) throw new AppError("Candidature déjà soumise", "ALREADY_EXISTS", 409);

      const vendor = await prisma.vendor.create({
        data: {
          userId:      req.user!.userId,
          shopName:    req.body.shopName,
          description: req.body.description,
          category:    req.body.category,
          city:        req.body.city,
          status:      "PENDING",
        },
      });
      res.status(201).json(vendor);
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/vendors/me — profil boutique (VENDOR)
router.get(
  "/me",
  verifyJWT,
  requireRole("VENDOR"),
  async (req: AuthRequest, res, next) => {
    try {
      const vendor = await prisma.vendor.findUnique({
        where:   { userId: req.user!.userId },
        include: { _count: { select: { products: true } } },
      });
      if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);
      res.json(vendor);
    } catch (e) {
      next(e);
    }
  }
);

// PATCH /api/vendors/me — modifier sa boutique (VENDOR)
router.patch(
  "/me",
  verifyJWT,
  requireRole("VENDOR"),
  validate(updateShopSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.userId } });
      if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);

      const updated = await prisma.vendor.update({
        where: { id: vendor.id },
        data:  req.body,
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/vendors/me/stats — stats (VENDOR)
router.get(
  "/me/stats",
  verifyJWT,
  requireRole("VENDOR"),
  async (req: AuthRequest, res, next) => {
    try {
      const vendor = await prisma.vendor.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);

      const [orderItems, productCount] = await Promise.all([
        prisma.orderItem.findMany({
          where:   { product: { vendorId: vendor.id } },
          include: { order: { select: { status: true, total: true, createdAt: true } } },
        }),
        prisma.product.count({ where: { vendorId: vendor.id } }),
      ]);

      const delivered = orderItems.filter((o) => o.order.status === "DELIVERED");
      const gmv       = delivered.reduce((s, o) => s + o.unitPrice * o.quantity, 0);
      const revenue   = Math.round(gmv * (1 - vendor.commission / 100));

      res.json({
        gmv,
        revenue,
        commission: vendor.commission,
        orders:     orderItems.length,
        products:   productCount,
      });
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/vendors/me/orders — commandes reçues (VENDOR)
router.get(
  "/me/orders",
  verifyJWT,
  requireRole("VENDOR"),
  async (req: AuthRequest, res, next) => {
    try {
      const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.userId } });
      if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);

      const page  = Number(req.query.page)  || 1;
      const limit = Number(req.query.limit) || 20;

      // Récupérer les IDs des commandes contenant au moins un produit du vendeur
      const orderItemsForVendor = await prisma.orderItem.findMany({
        where:  { product: { vendorId: vendor.id } },
        select: { orderId: true, productId: true, quantity: true, unitPrice: true, product: { select: { name: true, images: true } } },
      });

      const orderIds = [...new Set(orderItemsForVendor.map((i) => i.orderId))];
      const total    = orderIds.length;

      // Paginer sur les IDs
      const pagedIds = orderIds.slice((page - 1) * limit, page * limit);

      const orders = await prisma.order.findMany({
        where:   { id: { in: pagedIds } },
        include: {
          user:    { select: { name: true, phone: true } },
          address: true,
          items: {
            where:   { product: { vendorId: vendor.id } },
            include: { product: { select: { name: true, images: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      res.json({ data: orders, meta: { total, page, pages: Math.ceil(total / limit), limit } });
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/vendors/me/products — produits du vendeur (VENDOR)
router.get(
  "/me/products",
  verifyJWT,
  requireRole("VENDOR"),
  async (req: AuthRequest, res, next) => {
    try {
      const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.userId } });
      if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);

      const page  = Number(req.query.page)  || 1;
      const limit = Number(req.query.limit) || 20;

      const [data, total] = await Promise.all([
        prisma.product.findMany({
          where:   { vendorId: vendor.id },
          orderBy: { createdAt: "desc" },
          skip:    (page - 1) * limit,
          take:    limit,
          include: { category: true },
        }),
        prisma.product.count({ where: { vendorId: vendor.id } }),
      ]);

      res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
    } catch (e) {
      next(e);
    }
  }
);

// GET /api/vendors — list tous les vendeurs (ADMIN)
router.get(
  "/",
  verifyJWT,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      const page   = Number(req.query.page)   || 1;
      const limit  = Number(req.query.limit)  || 20;
      const status = req.query.status as string | undefined;

      const where = status ? { status: status as "PENDING" | "VALIDATED" | "SUSPENDED" } : {};

      const [data, total] = await Promise.all([
        prisma.vendor.findMany({
          where,
          include: {
            user:     { select: { name: true, email: true, phone: true } },
            _count:   { select: { products: true } },
          },
          orderBy: { createdAt: "desc" },
          skip:    (page - 1) * limit,
          take:    limit,
        }),
        prisma.vendor.count({ where }),
      ]);

      res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
