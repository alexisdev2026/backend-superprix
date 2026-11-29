import { Router } from "express";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { createReturnSchema, updateReturnStatusSchema } from "./schema";
import * as svc from "./service";

const router = Router();
router.use(verifyJWT);

// GET /api/returns — mes retours (USER)
router.get("/", async (req: AuthRequest, res, next) => {
  try {
    const page  = Number(req.query.page)  || 1;
    const limit = Number(req.query.limit) || 10;
    res.json(await svc.getUserReturns(req.user!.userId, page, limit));
  } catch (e) {
    next(e);
  }
});

// POST /api/returns — demander un retour (USER)
router.post("/", validate(createReturnSchema), async (req: AuthRequest, res, next) => {
  try {
    res.status(201).json(await svc.createReturn(req.user!.userId, req.body));
  } catch (e) {
    next(e);
  }
});

// GET /api/returns/:id — détail (USER)
router.get("/:id", async (req: AuthRequest, res, next) => {
  try {
    res.json(await svc.getReturnById(req.params.id, req.user!.userId));
  } catch (e) {
    next(e);
  }
});

// PUT /api/returns/:id/status — changer statut (ADMIN)
router.put(
  "/:id/status",
  requireRole("ADMIN"),
  validate(updateReturnStatusSchema),
  async (req: AuthRequest, res, next) => {
    try {
      res.json(await svc.updateStatus(req.params.id, req.body));
    } catch (e) {
      next(e);
    }
  }
);

export default router;
