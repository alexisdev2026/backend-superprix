import { z } from "zod";

export const listQuerySchema = z.object({
  page:      z.coerce.number().int().positive().default(1),
  limit:     z.coerce.number().int().min(1).max(50).default(20),
  category:  z.string().optional(),
  brand:     z.string().optional(),
  minPrice:  z.coerce.number().optional(),
  maxPrice:  z.coerce.number().optional(),
  sort:      z.enum(["price_asc", "price_desc", "newest", "popular"]).default("newest"),
  search:    z.string().optional(),
  flashSale: z.coerce.boolean().optional(),
});
