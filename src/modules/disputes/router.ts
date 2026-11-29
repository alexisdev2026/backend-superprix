import { Router } from "express";
import { verifyJWT, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { createDisputeSchema, updateDisputeStatusSchema } from "./schema";
import * as svc from "./service";

const router = Router();
router.use(verifyJWT);

// GET /api/disputes — mes litiges (USER)
router.get("/", async (req: AuthRequest, res, next) => {
  try {
    const page  = Number(req.query.page)  || 1;
    const limit = Number(req.query.limit) || 10;
    res.json(await svc.getUserDisputes(req.user!.userId, page, limit));
  } catch (e) {
    next(e);
  }
});

// POST /api/disputes — ouvrir un litige (USER)
router.post("/", validate(createDisputeSchema), async (req: AuthRequest, res, next) => {
  try {
    res.status(201).json(await svc.createDispute(req.user!.userId, req.body));
  } catch (e) {
    next(e);
  }
});

// GET /api/disputes/:id — détail (USER)
router.get("/:id", async (req: AuthRequest, res, next) => {
  try {
    res.json(await svc.getDisputeById(req.params.id, req.user!.userId));
  } catch (e) {
    next(e);
  }
});

// PUT /api/disputes/:id/status — changer statut (ADMIN)
router.put(
  "/:id/status",
  requireRole("ADMIN"),
  validate(updateDisputeStatusSchema),
  async (req: AuthRequest, res, next) => {
    try {
      res.json(await svc.updateStatus(req.params.id, req.body));
    } catch (e) {
      next(e);
    }
  }
);

export default router;
