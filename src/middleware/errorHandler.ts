import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";

export class AppError extends Error {
  constructor(
    message: string,
    public code: string = "INTERNAL_ERROR",
    public statusCode: number = 500
  ) {
    super(message);
    this.name = "AppError";
  }
}

function isAppError(err: unknown): err is AppError {
  return (
    err instanceof AppError ||
    (err instanceof Error &&
      typeof (err as AppError).statusCode === "number" &&
      typeof (err as AppError).code === "string")
  );
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  if (isAppError(err)) {
    res.status(err.statusCode).json({
      error:      err.message,
      code:       err.code,
      statusCode: err.statusCode,
    });
    return;
  }
  // Prisma: record not found
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    res.status(404).json({ error: "Ressource introuvable", code: "NOT_FOUND", statusCode: 404 });
    return;
  }
  // Prisma: unique constraint violation
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    res.status(409).json({ error: "Cette valeur existe déjà", code: "CONFLICT", statusCode: 409 });
    return;
  }

  console.error("[Unhandled]", err);
  res.status(500).json({
    error:      "Erreur interne du serveur",
    code:       "INTERNAL_ERROR",
    statusCode: 500,
  });
}
