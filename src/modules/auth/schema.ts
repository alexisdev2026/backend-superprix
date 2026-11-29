import { z } from "zod";

export const registerSchema = z.object({
  name:     z.string().min(2),
  email:    z.string().email().optional(),
  phone:    z.string().min(8).optional(),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum"),
}).refine((d) => d.email || d.phone, { message: "Email ou téléphone requis" });

export const loginSchema = z.object({
  email:    z.string().email().optional(),
  phone:    z.string().optional(),
  password: z.string().min(1),
}).refine((d) => d.email || d.phone, { message: "Email ou téléphone requis" });

export const refreshSchema = z.object({ refreshToken: z.string() });
