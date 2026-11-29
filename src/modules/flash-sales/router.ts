import { Router } from "express";
import { verifyJWT, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { createFlashSaleSchema, updateFlashSaleSchema } from "./schema";
import * as svc from "./service";

const router = Router();

// Routes publiques
router.get("/", async (req, res, next) => {
  try {
    res.json(await svc.listActive());
  } catch (e) {
    next(e);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    res.json(await svc.getById(req.params.id));
  } catch (e) {
    next(e);
  }
});

// Routes ADMIN uniquement
router.post(
  "/",
  verifyJWT,
  requireRole("ADMIN"),
  validate(createFlashSaleSchema),
  async (req, res, next) => {
    try {
      res.status(201).json(await svc.create(req.body));
    } catch (e) {
      next(e);
    }
  }
);

router.put(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  validate(updateFlashSaleSchema),
  async (req, res, next) => {
    try {
      res.json(await svc.update(req.params.id, req.body));
    } catch (e) {
      next(e);
    }
  }
);

router.delete(
  "/:id",
  verifyJWT,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      res.json(await svc.remove(req.params.id));
    } catch (e) {
      next(e);
    }
  }
);

export default router;
