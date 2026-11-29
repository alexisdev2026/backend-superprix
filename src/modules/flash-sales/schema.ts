import { z } from "zod";

export const createFlashSaleSchema = z.object({
  productId: z.string().uuid(),
  discount:  z.number().int().min(1).max(90),
  endsAt:    z.string().datetime(),
  active:    z.boolean().optional(),
});

export const updateFlashSaleSchema = createFlashSaleSchema.partial();

export type CreateFlashSaleInput = z.infer<typeof createFlashSaleSchema>;
export type UpdateFlashSaleInput = z.infer<typeof updateFlashSaleSchema>;
