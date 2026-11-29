import { z } from "zod";

export const createReturnSchema = z.object({
  orderId: z.string().uuid(),
  reason:  z.string().min(10).max(500),
  notes:   z.string().max(1000).optional(),
});

export const updateReturnStatusSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "REFUNDED"]),
  notes:  z.string().optional(),
});

export type CreateReturnInput       = z.infer<typeof createReturnSchema>;
export type UpdateReturnStatusInput = z.infer<typeof updateReturnStatusSchema>;
