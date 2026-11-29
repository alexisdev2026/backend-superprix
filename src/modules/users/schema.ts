import { z } from "zod";

export const updateProfileSchema = z.object({
  name:   z.string().min(2).optional(),
  avatar: z.string().url().optional(),
});

export const createAddressSchema = z.object({
  label:        z.string().min(1),
  quartier:     z.string().min(1),
  commune:      z.string().min(1),
  city:         z.string().default("Abidjan"),
  phone:        z.string().min(8),
  instructions: z.string().optional(),
  isDefault:    z.boolean().default(false),
});
