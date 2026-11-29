import { Router } from "express";
import { z } from "zod";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

const router = Router();

const categorySchema = z.object({
  name:     z.string().min(2),
  slug:     z.string().min(2),
  icon:     z.string().min(1),
  parentId: z.string().uuid().optional().nullable(),
});

// GET /api/categories — list (public)
router.get("/", async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where:   { parentId: null },
      include: { children: true },
      orderBy: { name: "asc" },
    });
    res.json({ data: categories });
  } catch (e) {
    next(e);
  }
});

// GET /api/categories/:slug — détail (public)
router.get("/:slug", async (req, res, next) => {
  try {
    const cat = await prisma.category.findUnique({
      where:   { slug: req.params.slug },
      include: { children: true },
    });
    if (!cat) throw new AppError("Catégorie introuvable", "NOT_FOUND", 404);
    res.json(cat);
  } catch (e) {
    next(e);
  }
});

// POST /api/categories — créer (ADMIN)
router.post(
  "/",
  verifyJWT,
  requireRole("ADMIN"),
  validate(categorySchema),
  async (req: AuthRequest, res, next) => {
    try {
      const existing = await prisma.category.findUnique({ where: { slug: req.body.slug } });
      if (existing) throw new AppError("Ce slug est déjà utilisé", "SLUG_CONFLICT", 409);

      const category = await prisma.category.create({ data: req.body });
      res.status(201).json(category);
    } catch (e) {
      next(e);
    }
  }
);

// PUT /api/categories/:id — modifier (ADMIN)
router.put(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  validate(categorySchema.partial()),
  async (req: AuthRequest, res, next) => {
    try {
      const cat = await prisma.category.findUnique({ where: { id: req.params.id } });
      if (!cat) throw new AppError("Catégorie introuvable", "NOT_FOUND", 404);

      if (req.body.slug && req.body.slug !== cat.slug) {
        const conflict = await prisma.category.findUnique({ where: { slug: req.body.slug } });
        if (conflict) throw new AppError("Ce slug est déjà utilisé", "SLUG_CONFLICT", 409);
      }

      const updated = await prisma.category.update({
        where: { id: req.params.id },
        data:  req.body,
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

// DELETE /api/categories/:id — supprimer (ADMIN, seulement si pas de produits liés)
router.delete(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  async (req: AuthRequest, res, next) => {
    try {
      const cat = await prisma.category.findUnique({ where: { id: req.params.id } });
      if (!cat) throw new AppError("Catégorie introuvable", "NOT_FOUND", 404);

      const productCount = await prisma.product.count({ where: { categoryId: req.params.id } });
      if (productCount > 0)
        throw new AppError(
          `Impossible de supprimer : ${productCount} produit(s) lié(s)`,
          "CATEGORY_IN_USE",
          409
        );

      await prisma.category.delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
);

// ─── Sous-catégories ──────────────────────────────────────────────────────────

const subcategorySchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  icon: z.string().min(1),
});

// GET /api/categories/:parentId/subcategories — liste sous-catégories d'un parent (public)
router.get("/:parentId/subcategories", async (req, res, next) => {
  try {
    const parent = await prisma.category.findUnique({ where: { id: req.params.parentId } });
    if (!parent) throw new AppError("Catégorie parente introuvable", "NOT_FOUND", 404);

    const subcategories = await prisma.category.findMany({
      where:   { parentId: req.params.parentId },
      orderBy: { name: "asc" },
    });
    res.json({ data: subcategories });
  } catch (e) {
    next(e);
  }
});

// POST /api/categories/:parentId/subcategories — créer une sous-catégorie (ADMIN)
router.post(
  "/:parentId/subcategories",
  verifyJWT,
  requireRole("ADMIN"),
  validate(subcategorySchema),
  async (req: AuthRequest, res, next) => {
    try {
      const parent = await prisma.category.findUnique({ where: { id: req.params.parentId } });
      if (!parent) throw new AppError("Catégorie parente introuvable", "NOT_FOUND", 404);

      const existing = await prisma.category.findUnique({ where: { slug: req.body.slug } });
      if (existing) throw new AppError("Ce slug est déjà utilisé", "SLUG_CONFLICT", 409);

      const subcategory = await prisma.category.create({
        data: {
          name:     req.body.name,
          slug:     req.body.slug,
          icon:     req.body.icon,
          parentId: req.params.parentId,
        },
      });
      res.status(201).json(subcategory);
    } catch (e) {
      next(e);
    }
  }
);

export default router;
