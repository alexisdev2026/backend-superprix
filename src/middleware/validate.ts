import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";

export const validate =
  (schema: ZodSchema, target: "body" | "query" | "params" = "body") =>
  (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      res.status(400).json({
        error:      result.error.errors[0].message,
        code:       "VALIDATION_ERROR",
        statusCode: 400,
        details:    result.error.errors,
      });
      return;
    }
    req[target] = result.data;
    next();
  };
