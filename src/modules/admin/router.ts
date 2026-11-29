import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { listSubscribersHandler } from "../newsletter/router";

const router = Router();
router.use(verifyJWT, requireRole("ADMIN"));

const updateOrderStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]),
});

const shippingZoneSchema = z.object({
  zone:     z.string().min(2),
  label:    z.string().min(2),
  standard: z.number().int().positive(),
  express:  z.number().int().positive(),
  delay:    z.string().min(1),
});

// ─── Stats globales ───────────────────────────────────────────────────────────

router.get("/stats", async (req, res, next) => {
  try {
    const [users, vendors, products, orders] = await Promise.all([
      prisma.user.count(),
      prisma.vendor.count({ where: { status: "VALIDATED" } }),
      prisma.product.count({ where: { status: "APPROVED" } }),
      prisma.order.count(),
    ]);
    const revenue = await prisma.order.aggregate({
      where: { status: { in: ["DELIVERED"] } },
      _sum:  { total: true },
    });
    res.json({ users, vendors, products, orders, gmv: revenue._sum.total ?? 0 });
  } catch (e) {
    next(e);
  }
});

// ─── Modération produits ──────────────────────────────────────────────────────

router.get("/products/pending", async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where:   { status: "PENDING" },
      include: { vendor: { select: { shopName: true } }, category: true },
      orderBy: { createdAt: "asc" },
    });
    res.json({ data: products });
  } catch (e) {
    next(e);
  }
});

router.patch("/products/:id/status", async (req: AuthRequest, res, next) => {
  try {
    const { status, reason } = req.body as { status: string; reason?: string };
    if (!["APPROVED", "REJECTED", "SUSPENDED"].includes(status))
      throw new AppError("Statut invalide", "INVALID_STATUS", 400);
    if (status === "REJECTED" && !reason)
      throw new AppError("Motif de rejet obligatoire", "MISSING_REASON", 400);

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data:  { status: status as "APPROVED" | "REJECTED" | "SUSPENDED" },
    });
    res.json(product);
  } catch (e) {
    next(e);
  }
});

// ─── Gestion vendeurs ─────────────────────────────────────────────────────────

// GET /api/admin/vendors — list tous vendeurs avec stats
router.get("/vendors", async (req, res, next) => {
  try {
    const page   = Number(req.query.page)   || 1;
    const limit  = Number(req.query.limit)  || 20;
    const status = req.query.status as string | undefined;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = status ? { status } : {};

    const [data, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        include: {
          user:   { select: { name: true, email: true, phone: true } },
          _count: { select: { products: true } },
        },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.vendor.count({ where }),
    ]);

    // Enrichir avec somme des commandes livrées
    const enriched = await Promise.all(
      data.map(async (vendor) => {
        const gmvResult = await prisma.orderItem.aggregate({
          where: { product: { vendorId: vendor.id }, order: { status: "DELIVERED" } },
          _sum:  { unitPrice: true },
        });
        return { ...vendor, gmv: gmvResult._sum.unitPrice ?? 0 };
      })
    );

    res.json({ data: enriched, meta: { total, page, pages: Math.ceil(total / limit), limit } });
  } catch (e) {
    next(e);
  }
});

router.patch("/vendors/:id/status", async (req, res, next) => {
  try {
    const { status } = req.body as { status: string };
    if (!["VALIDATED", "SUSPENDED"].includes(status))
      throw new AppError("Statut invalide", "INVALID_STATUS", 400);

    const vendor = await prisma.vendor.update({
      where: { id: req.params.id },
      data:  { status: status as "VALIDATED" | "SUSPENDED" },
    });

    if (status === "VALIDATED") {
      await prisma.user.update({
        where: { id: vendor.userId },
        data:  { role: "VENDOR" },
      });
    }

    res.json(vendor);
  } catch (e) {
    next(e);
  }
});

// ─── Gestion commandes ────────────────────────────────────────────────────────

// GET /api/admin/orders — list toutes commandes paginées
router.get("/orders", async (req, res, next) => {
  try {
    const page   = Number(req.query.page)   || 1;
    const limit  = Number(req.query.limit)  || 20;
    const status = req.query.status as string | undefined;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = status ? { status } : {};

    const [data, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          user:    { select: { name: true, email: true, phone: true } },
          address: true,
          items:   { include: { product: { select: { name: true, images: true } } } },
        },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.order.count({ where }),
    ]);

    res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
  } catch (e) {
    next(e);
  }
});

// PATCH /api/admin/orders/:id/status — changer statut commande
router.patch(
  "/orders/:id/status",
  validate(updateOrderStatusSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const order = await prisma.order.findUnique({ where: { id: req.params.id } });
      if (!order) throw new AppError("Commande introuvable", "NOT_FOUND", 404);

      const updated = await prisma.order.update({
        where: { id: req.params.id },
        data:  { status: req.body.status },
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// ─── Gestion utilisateurs ─────────────────────────────────────────────────────

router.get("/users", async (req, res, next) => {
  try {
    const page  = Number(req.query.page)  || 1;
    const limit = Number(req.query.limit) || 20;
    const [data, total] = await Promise.all([
      prisma.user.findMany({
        select:  {
          id: true, name: true, email: true, phone: true,
          role: true, isActive: true, createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.user.count(),
    ]);
    res.json({ data, meta: { total, page, pages: Math.ceil(total / limit), limit } });
  } catch (e) {
    next(e);
  }
});

router.patch("/users/:id/toggle", async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw new AppError("Utilisateur introuvable", "NOT_FOUND", 404);
    const updated = await prisma.user.update({
      where:  { id: req.params.id },
      data:   { isActive: !user.isActive },
      select: { id: true, isActive: true },
    });
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// ─── Sous-catégories (vue admin) ─────────────────────────────────────────────

// GET /api/admin/subcategories — toutes les sous-catégories avec leur parent
router.get("/subcategories", async (req, res, next) => {
  try {
    const subcategories = await prisma.category.findMany({
      where:   { parentId: { not: null } },
      include: { parent: { select: { id: true, name: true, slug: true } } },
      orderBy: [{ parent: { name: "asc" } }, { name: "asc" }],
    });
    res.json({ data: subcategories });
  } catch (e) {
    next(e);
  }
});

// GET /api/admin/categories/:id/subcategories — sous-catégories d'un parent (ADMIN)
router.get("/categories/:id/subcategories", async (req, res, next) => {
  try {
    const parent = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!parent) throw new AppError("Catégorie parente introuvable", "NOT_FOUND", 404);

    const subcategories = await prisma.category.findMany({
      where:   { parentId: req.params.id },
      orderBy: { name: "asc" },
    });
    res.json({ data: subcategories });
  } catch (e) {
    next(e);
  }
});

// ─── Zones de livraison ───────────────────────────────────────────────────────

// GET /api/admin/shipping — list zones
router.get("/shipping", async (req, res, next) => {
  try {
    const zones = await prisma.shipping.findMany({ orderBy: { zone: "asc" } });
    res.json({ data: zones });
  } catch (e) {
    next(e);
  }
});

// POST /api/admin/shipping — créer zone
router.post(
  "/shipping",
  validate(shippingZoneSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const conflict = await prisma.shipping.findUnique({ where: { zone: req.body.zone } });
      if (conflict) throw new AppError("Cette zone existe déjà", "ZONE_CONFLICT", 409);

      const zone = await prisma.shipping.create({ data: req.body });
      res.status(201).json(zone);
    } catch (e) {
      next(e);
    }
  }
);

// PUT /api/admin/shipping/:id — modifier zone
router.put(
  "/shipping/:id",
  validate(shippingZoneSchema.partial()),
  async (req: AuthRequest, res, next) => {
    try {
      const zone = await prisma.shipping.findUnique({ where: { id: req.params.id } });
      if (!zone) throw new AppError("Zone introuvable", "NOT_FOUND", 404);

      if (req.body.zone && req.body.zone !== zone.zone) {
        const conflict = await prisma.shipping.findUnique({ where: { zone: req.body.zone } });
        if (conflict) throw new AppError("Cette zone existe déjà", "ZONE_CONFLICT", 409);
      }

      const updated = await prisma.shipping.update({
        where: { id: req.params.id },
        data:  req.body,
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/admin/shipping/:id — supprimer zone
router.delete("/shipping/:id", async (req: AuthRequest, res, next) => {
  try {
    const zone = await prisma.shipping.findUnique({ where: { id: req.params.id } });
    if (!zone) throw new AppError("Zone introuvable", "NOT_FOUND", 404);

    await prisma.shipping.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

// ─── Newsletter ───────────────────────────────────────────────────────────────

// GET /api/admin/newsletter — liste abonnés actifs paginée
router.get("/newsletter", listSubscribersHandler);

export default router;
