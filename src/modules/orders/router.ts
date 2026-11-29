import { Router } from "express";
import { verifyJWT, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { createOrderSchema } from "./schema";
import * as svc from "./service";

const router = Router();
router.use(verifyJWT);

router.get("/", async (req: AuthRequest, res, next) => {
  try {
    const page  = Number(req.query.page)  || 1;
    const limit = Number(req.query.limit) || 10;
    res.json(await svc.getUserOrders(req.user!.userId, page, limit));
  } catch (e) {
    next(e);
  }
});

router.post("/", validate(createOrderSchema), async (req: AuthRequest, res, next) => {
  try {
    res.status(201).json(await svc.createOrder(req.user!.userId, req.body));
  } catch (e) {
    next(e);
  }
});

router.get("/:id", async (req: AuthRequest, res, next) => {
  try {
    res.json(await svc.getOrderById(req.params.id, req.user!.userId));
  } catch (e) {
    next(e);
  }
});

export default router;
