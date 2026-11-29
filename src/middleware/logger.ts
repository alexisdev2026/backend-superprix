import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const correlationId = uuidv4();
  req.headers["x-correlation-id"] = correlationId;
  const start = Date.now();
  res.on("finish", () => {
    console.log(JSON.stringify({
      correlationId,
      method:  req.method,
      path:    req.path,
      status:  res.statusCode,
      ms:      Date.now() - start,
      ip:      req.ip,
    }));
  });
  next();
}
