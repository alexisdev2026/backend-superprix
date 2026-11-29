import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";

export async function getCart(userId: string) {
  const cart = await prisma.cart.findUnique({
    where:   { userId },
    include: {
      items: {
        include: { product: { include: { category: true } } },
      },
    },
  });
  if (!cart) return { items: [], subtotal: 0, itemCount: 0 };

  type CartItemWithProduct = (typeof cart.items)[0];
  const subtotal  = cart.items.reduce((s: number, i: CartItemWithProduct) => s + i.product.price * i.quantity, 0);
  const itemCount = cart.items.reduce((s: number, i: CartItemWithProduct) => s + i.quantity, 0);
  return { ...cart, subtotal, itemCount };
}

export async function addItem(userId: string, productId: string, quantity: number) {
  const product = await prisma.product.findFirst({
    where: { id: productId, status: "APPROVED" },
  });
  if (!product) throw new AppError("Produit introuvable", "NOT_FOUND", 404);
  if (product.stock < quantity) throw new AppError("Stock insuffisant", "INSUFFICIENT_STOCK", 409);

  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) cart = await prisma.cart.create({ data: { userId } });

  const existing = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId },
  });

  if (existing) {
    const newQty = existing.quantity + quantity;
    if (product.stock < newQty) throw new AppError("Stock insuffisant", "INSUFFICIENT_STOCK", 409);
    await prisma.cartItem.update({
      where: { id: existing.id },
      data:  { quantity: newQty },
    });
  } else {
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId, quantity },
    });
  }

  return getCart(userId);
}

export async function updateItem(userId: string, productId: string, quantity: number) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) throw new AppError("Panier introuvable", "NOT_FOUND", 404);

  const item = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId },
  });
  if (!item) throw new AppError("Article introuvable", "NOT_FOUND", 404);

  if (quantity === 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  } else {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (product && product.stock < quantity)
      throw new AppError("Stock insuffisant", "INSUFFICIENT_STOCK", 409);
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
  }
  return getCart(userId);
}

export async function clearCart(userId: string) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
}
