import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { listQuerySchema } from "./schema";
import * as svc from "./service";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

const router = Router();

// Slugify : minuscules, accents → ascii, espaces → tirets, nettoyage
function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s]+/g, "-");
}

const productSchema = z.object({
  name:            z.string().min(2),
  categoryId:      z.string().uuid(),
  price:           z.number().int().positive(),
  originalPrice:   z.number().int().positive().optional(),
  stock:           z.number().int().min(0).default(0),
  description:     z.string().min(10),
  images:          z.array(z.string()).default([]),
  brand:           z.string().optional(),
  badge:           z.enum(["SALE", "NEW", "TOP"]).optional().nullable(),
  specs:           z.record(z.string()).optional(),
  isFlashSale:     z.boolean().default(false),
  flashSaleEndsAt: z.string().datetime().optional().nullable(),
});

// ─── Routes GET publiques ────────────────────────────────────────────────────

// GET /api/products — liste (public)
router.get("/", validate(listQuerySchema, "query"), async (req, res, next) => {
  try {
    const query = req.query as unknown as Parameters<typeof svc.listProducts>[0];
    res.json(await svc.listProducts(query));
  } catch (e) {
    next(e);
  }
});

// GET /api/products/flash-sales — flash sales (public)
router.get("/flash-sales", async (req, res, next) => {
  try {
    res.json({ data: await svc.getFlashSales() });
  } catch (e) {
    next(e);
  }
});

// GET /api/products/vendor/mine — produits du vendeur connecté (VENDOR)
// Doit être AVANT /:slug pour ne pas être capturé comme slug
router.get(
  "/vendor/mine",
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

// GET /api/products/:slug — fiche produit (public)
router.get("/:slug", async (req, res, next) => {
  try {
    res.json(await svc.getProduct(req.params.slug));
  } catch (e) {
    next(e);
  }
});

// ─── Routes CRUD vendeur / admin ─────────────────────────────────────────────

// POST /api/products — créer produit (VENDOR ou ADMIN)
router.post(
  "/",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  validate(productSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      let vendorId: string | null = null;
      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor) throw new AppError("Boutique introuvable", "NOT_FOUND", 404);
        vendorId = vendor.id;
      }

      // Générer un slug unique
      let baseSlug = slugify(req.body.name);
      let slug     = baseSlug;
      let attempt  = 0;
      while (await prisma.product.findUnique({ where: { slug } })) {
        attempt++;
        slug = `${baseSlug}-${attempt}`;
      }

      const status = role === "ADMIN" ? "APPROVED" : "PENDING";

      const product = await prisma.product.create({
        data: {
          ...req.body,
          slug,
          vendorId,
          status,
        },
        include: { category: true },
      });

      res.status(201).json(product);
    } catch (e) {
      next(e);
    }
  }
);

// PUT /api/products/:id — modifier (VENDOR propriétaire ou ADMIN)
router.put(
  "/:id",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  validate(productSchema.partial()),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      const product = await prisma.product.findUnique({ where: { id: req.params.id } });
      if (!product) throw new AppError("Produit introuvable", "NOT_FOUND", 404);

      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor || product.vendorId !== vendor.id)
          throw new AppError("Accès refusé à ce produit", "FORBIDDEN", 403);
      }

      // Re-générer le slug si le nom change
      let extraData: Record<string, unknown> = {};
      if (req.body.name && req.body.name !== product.name) {
        let baseSlug = slugify(req.body.name);
        let slug     = baseSlug;
        let attempt  = 0;
        while (true) {
          const conflict = await prisma.product.findUnique({ where: { slug } });
          if (!conflict || conflict.id === req.params.id) break;
          attempt++;
          slug = `${baseSlug}-${attempt}`;
        }
        extraData.slug = slug;
      }

      const updated = await prisma.product.update({
        where:   { id: req.params.id },
        data:    { ...req.body, ...extraData },
        include: { category: true },
      });

      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/products/:id — supprimer (VENDOR propriétaire ou ADMIN)
router.delete(
  "/:id",
  verifyJWT,
  requireRole("VENDOR", "ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const { role, userId } = req.user!;

      const product = await prisma.product.findUnique({ where: { id: req.params.id } });
      if (!product) throw new AppError("Produit introuvable", "NOT_FOUND", 404);

      if (role === "VENDOR") {
        const vendor = await prisma.vendor.findUnique({ where: { userId } });
        if (!vendor || product.vendorId !== vendor.id)
          throw new AppError("Accès refusé à ce produit", "FORBIDDEN", 403);
      }

      await prisma.product.delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
);

export default router;
