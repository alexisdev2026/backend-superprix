import { z } from "zod";

export const createDisputeSchema = z.object({
  orderId:     z.string().uuid(),
  subject:     z.string().min(5).max(200),
  description: z.string().min(20).max(2000),
});

export const updateDisputeStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "RESOLVED", "CLOSED"]),
});

export type CreateDisputeInput       = z.infer<typeof createDisputeSchema>;
export type UpdateDisputeStatusInput = z.infer<typeof updateDisputeStatusSchema>;
