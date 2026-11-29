import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { CreateReturnInput, UpdateReturnStatusInput } from "./schema";

export async function getUserReturns(userId: string, page: number, limit: number) {
  const [data, total] = await Promise.all([
    prisma.return.findMany({
      where: {
        order: { userId },
      },
      include: {
        order: {
          select: {
            id:     true,
            status: true,
            total:  true,
            items: {
              include: { product: { select: { name: true, images: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip:    (page - 1) * limit,
      take:    limit,
    }),
    prisma.return.count({ where: { order: { userId } } }),
  ]);

  return { data, meta: { total, page, pages: Math.ceil(total / limit), limit } };
}

export async function createReturn(userId: string, data: CreateReturnInput) {
  // Vérifier que la commande existe et appartient à l'utilisateur
  const order = await prisma.order.findUnique({ where: { id: data.orderId } });
  if (!order) throw new AppError("Commande introuvable", "NOT_FOUND", 404);
  if (order.userId !== userId) throw new AppError("Accès refusé", "FORBIDDEN", 403);
  if (order.status !== "DELIVERED")
    throw new AppError(
      "Un retour ne peut être demandé que pour une commande livrée",
      "INVALID_STATUS",
      422
    );

  // Vérifier qu'un retour n'existe pas déjà pour cette commande
  const existing = await prisma.return.findFirst({ where: { orderId: data.orderId } });
  if (existing) throw new AppError("Un retour existe déjà pour cette commande", "ALREADY_EXISTS", 409);

  const [ret] = await prisma.$transaction([
    prisma.return.create({
      data: {
        orderId: data.orderId,
        reason:  data.reason,
        notes:   data.notes,
      },
      include: { order: { select: { id: true, total: true, status: true } } },
    }),
    prisma.order.update({
      where: { id: data.orderId },
      data:  { status: "RETURN_REQUESTED" },
    }),
  ]);

  return ret;
}

export async function getReturnById(id: string, userId: string) {
  const ret = await prisma.return.findUnique({
    where:   { id },
    include: {
      order: {
        select: {
          id:     true,
          userId: true,
          status: true,
          total:  true,
          items: {
            include: { product: { select: { name: true, images: true, price: true } } },
          },
        },
      },
    },
  });

  if (!ret) throw new AppError("Retour introuvable", "NOT_FOUND", 404);
  if (ret.order.userId !== userId) throw new AppError("Accès refusé", "FORBIDDEN", 403);

  return ret;
}

export async function updateStatus(id: string, data: UpdateReturnStatusInput) {
  const ret = await prisma.return.findUnique({
    where:   { id },
    include: { order: { select: { id: true } } },
  });
  if (!ret) throw new AppError("Retour introuvable", "NOT_FOUND", 404);

  const updates: Array<Promise<unknown>> = [
    prisma.return.update({
      where: { id },
      data:  { status: data.status, notes: data.notes },
    }),
  ];

  // Si remboursé, passer la commande à CASH_REFUNDED
  if (data.status === "REFUNDED") {
    updates.push(
      prisma.order.update({
        where: { id: ret.order.id },
        data:  { status: "CASH_REFUNDED" },
      })
    );
  }

  const [updated] = await Promise.all(updates);
  return updated;
}
