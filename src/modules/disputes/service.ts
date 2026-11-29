import { prisma } from "../../config/database";
import { AppError } from "../../middleware/errorHandler";
import { CreateDisputeInput, UpdateDisputeStatusInput } from "./schema";

const ORDER_SELECT = {
  id:     true,
  status: true,
  total:  true,
  createdAt: true,
};

export async function getUserDisputes(userId: string, page: number, limit: number) {
  const [data, total] = await Promise.all([
    prisma.dispute.findMany({
      where:   { userId },
      include: { order: { select: ORDER_SELECT } },
      orderBy: { createdAt: "desc" },
      skip:    (page - 1) * limit,
      take:    limit,
    }),
    prisma.dispute.count({ where: { userId } }),
  ]);

  return { data, meta: { total, page, pages: Math.ceil(total / limit), limit } };
}

export async function createDispute(userId: string, data: CreateDisputeInput) {
  // Vérifier que la commande existe et appartient à l'utilisateur
  const order = await prisma.order.findUnique({ where: { id: data.orderId } });
  if (!order) throw new AppError("Commande introuvable", "NOT_FOUND", 404);
  if (order.userId !== userId) throw new AppError("Accès refusé", "FORBIDDEN", 403);

  // Un seul litige actif par commande
  const existing = await prisma.dispute.findFirst({
    where: {
      orderId: data.orderId,
      status:  { notIn: ["RESOLVED", "CLOSED"] },
    },
  });
  if (existing)
    throw new AppError(
      "Un litige est déjà en cours pour cette commande",
      "ALREADY_EXISTS",
      409
    );

  const dispute = await prisma.dispute.create({
    data: {
      userId,
      orderId:     data.orderId,
      subject:     data.subject,
      description: data.description,
      status:      "OPEN",
    },
    include: { order: { select: ORDER_SELECT } },
  });

  return dispute;
}

export async function getDisputeById(id: string, userId: string) {
  const dispute = await prisma.dispute.findUnique({
    where:   { id },
    include: {
      order: {
        select: {
          ...ORDER_SELECT,
          items: {
            include: { product: { select: { name: true, images: true, price: true } } },
          },
        },
      },
    },
  });

  if (!dispute) throw new AppError("Litige introuvable", "NOT_FOUND", 404);
  if (dispute.userId !== userId) throw new AppError("Accès refusé", "FORBIDDEN", 403);

  return dispute;
}

export async function updateStatus(id: string, data: UpdateDisputeStatusInput) {
  const dispute = await prisma.dispute.findUnique({ where: { id } });
  if (!dispute) throw new AppError("Litige introuvable", "NOT_FOUND", 404);

  return prisma.dispute.update({
    where:   { id },
    data:    { status: data.status },
    include: { order: { select: ORDER_SELECT } },
  });
}
