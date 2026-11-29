import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { z } from "zod";
import { createOrderSchema } from "./schema";
import type { Prisma } from "@prisma/client";

const SHIPPING_RATES: Record<string, number> = {
  STANDARD: 1500,
  EXPRESS:  3500,
  RELAY:    1000,
};
const FREE_THRESHOLD = 5000;

export async function createOrder(userId: string, data: z.infer<typeof createOrderSchema>) {
  const order = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const cart = await tx.cart.findUnique({
      where:   { userId },
      include: { items: { include: { product: true } } },
    });
    if (!cart || cart.items.length === 0)
      throw new AppError("Panier vide", "EMPTY_CART", 400);

    const address = await tx.address.findFirst({
      where: { id: data.addressId, userId },
    });
    if (!address) throw new AppError("Adresse introuvable", "NOT_FOUND", 404);

    for (const item of cart.items) {
      if (item.product.stock < item.quantity)
        throw new AppError(`Stock insuffisant : ${item.product.name}`, "INSUFFICIENT_STOCK", 409);
      if (item.product.status !== "APPROVED")
        throw new AppError(`Produit non disponible : ${item.product.name}`, "UNAVAILABLE", 409);
    }

    type CartItemFull = (typeof cart.items)[0];
    const subtotal = cart.items.reduce((s: number, i: CartItemFull) => s + i.product.price * i.quantity, 0);
    const shipping =
      subtotal >= FREE_THRESHOLD && data.shippingMode === "STANDARD"
        ? 0
        : (SHIPPING_RATES[data.shippingMode] ?? 1500);

    let discount = 0;
    if (data.couponCode) {
      const coupon = await tx.coupon.findFirst({
        where: {
          code:   data.couponCode,
          active: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      });
      if (
        coupon &&
        subtotal >= coupon.minOrder &&
        (coupon.maxUses === null || coupon.usedCount < coupon.maxUses)
      ) {
        discount =
          coupon.type === "PERCENT"
            ? Math.round(subtotal * coupon.value / 100)
            : coupon.value;
        await tx.coupon.update({
          where: { id: coupon.id },
          data:  { usedCount: { increment: 1 } },
        });
      }
    }

    const total = Math.max(0, subtotal + shipping - discount);

    const createdOrder = await tx.order.create({
      data: {
        userId,
        addressId:     data.addressId,
        paymentMethod: "CASH",          // TOUJOURS CASH
        status:        "PENDING_CASH",
        shippingMode:  data.shippingMode,
        subtotal,
        shipping,
        discount,
        total,
        couponCode: data.couponCode,
        notes:      data.notes,
        items: {
          create: cart.items.map((i: CartItemFull) => ({
            productId: i.productId,
            quantity:  i.quantity,
            unitPrice: i.product.price,
          })),
        },
      },
      include: { items: { include: { product: true } }, address: true },
    });

    for (const item of cart.items) {
      await tx.product.update({
        where: { id: item.productId },
        data:  {
          stock:     { decrement: item.quantity },
          soldCount: { increment: item.quantity },
        },
      });
    }

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    return createdOrder;
  });

  return order;
}

export async function getUserOrders(userId: string, page = 1, limit = 10) {
  const skip = (page - 1) * limit;
  const [data, total] = await Promise.all([
    prisma.order.findMany({
      where:   { userId },
      include: {
        items:   { include: { product: { select: { name: true, images: true } } } },
        address: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.order.count({ where: { userId } }),
  ]);
  return { data, meta: { total, page, pages: Math.ceil(total / limit), limit } };
}

export async function getOrderById(orderId: string, userId: string) {
  const order = await prisma.order.findFirst({
    where:   { id: orderId, userId },
    include: {
      items:   { include: { product: { select: { name: true, images: true, slug: true } } } },
      address: true,
    },
  });
  if (!order) throw new AppError("Commande introuvable", "NOT_FOUND", 404);
  return order;
}
