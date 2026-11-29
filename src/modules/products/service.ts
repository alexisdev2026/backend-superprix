import { prisma } from "../../config/database";
import { z } from "zod";
import { listQuerySchema } from "./schema";
import { AppError } from "../../middleware/errorHandler";

type SortOption = "price_asc" | "price_desc" | "newest" | "popular";

function buildOrderBy(sort: SortOption) {
  if (sort === "price_asc")  return { price: "asc"      as const };
  if (sort === "price_desc") return { price: "desc"     as const };
  if (sort === "popular")    return { soldCount: "desc" as const };
  return { createdAt: "desc" as const };
}

export async function listProducts(query: z.infer<typeof listQuerySchema>) {
  const { page, limit, category, brand, minPrice, maxPrice, sort, search, flashSale } = query;
  const skip = (page - 1) * limit;

  // Build where clause with explicit typing
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: Record<string, any> = { status: "APPROVED" };

  if (category) where["category"] = { slug: category };
  if (brand)    where["brand"]    = { contains: brand, mode: "insensitive" };

  if (minPrice !== undefined || maxPrice !== undefined) {
    where["price"] = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    };
  }

  if (search) {
    where["OR"] = [
      { name:        { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { brand:       { contains: search, mode: "insensitive" } },
    ];
  }

  if (flashSale) {
    where["isFlashSale"]    = true;
    where["flashSaleEndsAt"] = { gt: new Date() };
  }

  const orderBy = buildOrderBy(sort);

  const [data, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        category: true,
        vendor:   { select: { shopName: true } },
      },
    }),
    prisma.product.count({ where }),
  ]);

  return { data, meta: { total, page, pages: Math.ceil(total / limit), limit } };
}

export async function getProduct(slug: string) {
  const product = await prisma.product.findFirst({
    where:   { slug, status: "APPROVED" },
    include: {
      category: true,
      vendor:   { select: { id: true, shopName: true, city: true } },
      reviews: {
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take:    10,
      },
    },
  });
  if (!product) throw new AppError("Produit introuvable", "NOT_FOUND", 404);
  return product;
}

export async function getFlashSales() {
  return prisma.product.findMany({
    where: {
      status:          "APPROVED",
      isFlashSale:     true,
      flashSaleEndsAt: { gt: new Date() },
      stock:           { gt: 0 },
    },
    orderBy: { flashSaleEndsAt: "asc" },
    include: { category: true },
  });
}
