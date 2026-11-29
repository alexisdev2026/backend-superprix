import { Router } from "express";
import { verifyJWT, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { updateProfileSchema, createAddressSchema } from "./schema";

const router = Router();
router.use(verifyJWT);

// Profil
router.get("/me", async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where:  { id: req.user!.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, avatar: true, createdAt: true },
    });
    res.json(user);
  } catch (e) {
    next(e);
  }
});

router.patch("/me", validate(updateProfileSchema), async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.update({
      where:  { id: req.user!.userId },
      data:   req.body,
      select: { id: true, name: true, email: true, phone: true, role: true, avatar: true },
    });
    res.json(user);
  } catch (e) {
    next(e);
  }
});

// Adresses
router.get("/addresses", async (req: AuthRequest, res, next) => {
  try {
    const addresses = await prisma.address.findMany({
      where:   { userId: req.user!.userId },
      orderBy: [{ isDefault: "desc" }, { id: "asc" }],
    });
    res.json({ data: addresses });
  } catch (e) {
    next(e);
  }
});

router.post("/addresses", validate(createAddressSchema), async (req: AuthRequest, res, next) => {
  try {
    if (req.body.isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user!.userId },
        data:  { isDefault: false },
      });
    }
    const address = await prisma.address.create({
      data: { ...req.body, userId: req.user!.userId },
    });
    res.status(201).json(address);
  } catch (e) {
    next(e);
  }
});

router.patch("/addresses/:id", validate(createAddressSchema.partial()), async (req: AuthRequest, res, next) => {
  try {
    const addr = await prisma.address.findFirst({
      where: { id: req.params.id, userId: req.user!.userId },
    });
    if (!addr) throw new AppError("Adresse introuvable", "NOT_FOUND", 404);

    if (req.body.isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user!.userId },
        data:  { isDefault: false },
      });
    }

    const updated = await prisma.address.update({
      where: { id: req.params.id },
      data:  req.body,
    });
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

router.delete("/addresses/:id", async (req: AuthRequest, res, next) => {
  try {
    const addr = await prisma.address.findFirst({
      where: { id: req.params.id, userId: req.user!.userId },
    });
    if (!addr) throw new AppError("Adresse introuvable", "NOT_FOUND", 404);
    await prisma.address.delete({ where: { id: req.params.id } });
    res.json({ message: "Adresse supprimée" });
  } catch (e) {
    next(e);
  }
});

export default router;
