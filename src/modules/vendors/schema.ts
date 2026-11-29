import { z } from "zod";

export const registerVendorSchema = z.object({
  shopName:    z.string().min(3),
  description: z.string().min(10).optional(),
  category:    z.string().optional(),
  city:        z.string().default("Abidjan"),
  phone:       z.string().min(8),
  idType:      z.string().min(1),
  acceptCash:  z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter le paiement cash" }),
  }),
});
