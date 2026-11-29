import { z } from "zod";

export const createOrderSchema = z.object({
  addressId:    z.string().uuid(),
  shippingMode: z.enum(["STANDARD", "EXPRESS", "RELAY"]).default("STANDARD"),
  couponCode:   z.string().optional(),
  notes:        z.string().optional(),
  // paymentMethod n'est PAS exposé — toujours CASH
});
