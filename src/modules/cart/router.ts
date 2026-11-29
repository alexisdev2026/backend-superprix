import { Router } from "express";
import { verifyJWT, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { addItemSchema, updateItemSchema } from "./schema";
import * as svc from "./service";

const router = Router();
router.use(verifyJWT);

router.get("/", async (req: AuthRequest, res, next) => {
  try {
    res.json(await svc.getCart(req.user!.userId));
  } catch (e) {
    next(e);
  }
});

router.post("/items", validate(addItemSchema), async (req: AuthRequest, res, next) => {
  try {
    res.status(201).json(
      await svc.addItem(req.user!.userId, req.body.productId, req.body.quantity)
    );
  } catch (e) {
    next(e);
  }
});

router.patch("/items/:productId", validate(updateItemSchema), async (req: AuthRequest, res, next) => {
  try {
    res.json(
      await svc.updateItem(req.user!.userId, req.params.productId, req.body.quantity)
    );
  } catch (e) {
    next(e);
  }
});

router.delete("/items/:productId", async (req: AuthRequest, res, next) => {
  try {
    await svc.updateItem(req.user!.userId, req.params.productId, 0);
    res.json({ message: "Article retiré" });
  } catch (e) {
    next(e);
  }
});

router.delete("/", async (req: AuthRequest, res, next) => {
  try {
    await svc.clearCart(req.user!.userId);
    res.json({ message: "Panier vidé" });
  } catch (e) {
    next(e);
  }
});

export default router;
