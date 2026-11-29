import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { CreateFlashSaleInput, UpdateFlashSaleInput } from "./schema";

const PRODUCT_SELECT = {
  id:       true,
  name:     true,
  slug:     true,
  images:   true,
  price:    true,
  originalPrice: true,
  avgRating: true,
  stock:    true,
} as const;

export async function listActive() {
  const now = new Date();
  const flashSales = await prisma.flashSale.findMany({
    where:   { active: true, endsAt: { gt: now } },
    include: { product: { select: PRODUCT_SELECT } },
    orderBy: { endsAt: "asc" },
  });
  return { data: flashSales };
}

export async function getById(id: string) {
  const flashSale = await prisma.flashSale.findUnique({
    where:   { id },
    include: { product: { select: PRODUCT_SELECT } },
  });
  if (!flashSale) throw new AppError("Vente flash introuvable", "NOT_FOUND", 404);
  return flashSale;
}

export async function create(data: CreateFlashSaleInput) {
  const product = await prisma.product.findUnique({ where: { id: data.productId } });
  if (!product) throw new AppError("Produit introuvable", "NOT_FOUND", 404);

  const existing = await prisma.flashSale.findUnique({ where: { productId: data.productId } });
  if (existing) throw new AppError("Ce produit est déjà en vente flash", "ALREADY_EXISTS", 409);

  const [flashSale] = await prisma.$transaction([
    prisma.flashSale.create({ data }),
    prisma.product.update({
      where: { id: data.productId },
      data: {
        isFlashSale:     true,
        flashSaleEndsAt: new Date(data.endsAt),
      },
    }),
  ]);

  return flashSale;
}

export async function update(id: string, data: UpdateFlashSaleInput) {
  const existing = await prisma.flashSale.findUnique({ where: { id } });
  if (!existing) throw new AppError("Vente flash introuvable", "NOT_FOUND", 404);

  const updated = await prisma.flashSale.update({
    where:   { id },
    data,
    include: { product: { select: PRODUCT_SELECT } },
  });

  // Synchroniser flashSaleEndsAt sur le produit si endsAt a changé
  if (data.endsAt) {
    await prisma.product.update({
      where: { id: existing.productId },
      data:  { flashSaleEndsAt: new Date(data.endsAt) },
    });
  }

  return updated;
}

export async function remove(id: string) {
  const existing = await prisma.flashSale.findUnique({ where: { id } });
  if (!existing) throw new AppError("Vente flash introuvable", "NOT_FOUND", 404);

  await prisma.$transaction([
    prisma.flashSale.delete({ where: { id } }),
    prisma.product.update({
      where: { id: existing.productId },
      data:  { isFlashSale: false, flashSaleEndsAt: null },
    }),
  ]);

  return { message: "Vente flash supprimée" };
}
