import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { validate } from "../../middleware/validate";
import { sendMail, isMailConfigured, MAIL_FROM } from "../../utils/mailer";

const router = Router();

// ─── Rate limit spécifique : 10 req/15min/IP ─────────────────────────────────
const contactLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: process.env.NODE_ENV !== "production" ? 100 : 10,
  message: { error: "Trop de messages envoyés", code: "RATE_LIMITED", statusCode: 429 },
});

// ─── Schema Zod ──────────────────────────────────────────────────────────────
const contactSchema = z.object({
  nom:     z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
  email:   z.string().email("Adresse e-mail invalide"),
  sujet:   z.enum(["Livraison", "Paiement", "Retour", "Commande", "Autre"], {
    errorMap: () => ({ message: "Sujet invalide" }),
  }),
  message: z
    .string()
    .min(10, "Le message doit contenir au moins 10 caractères")
    .max(1000, "Le message ne peut pas dépasser 1000 caractères"),
});

type ContactInput = z.infer<typeof contactSchema>;

// ─── POST /api/contact (public) ───────────────────────────────────────────────
router.post(
  "/",
  contactLimiter,
  validate(contactSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { nom, email, sujet, message } = req.body as ContactInput;

      const dest = process.env.CONTACT_EMAIL ?? MAIL_FROM;

      if (isMailConfigured()) {
        const esc = (s: string) =>
          s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

        await sendMail({
          to:      dest,
          replyTo: email, // « Répondre » écrit directement au visiteur
          subject: `[Contact SuperPrix] ${sujet} — ${nom}`,
          text: [`Nom    : ${nom}`, `Email  : ${email}`, `Sujet  : ${sujet}`, "", message].join("\n"),
          html: `
            <p><strong>Nom</strong> : ${esc(nom)}</p>
            <p><strong>Email</strong> : ${esc(email)}</p>
            <p><strong>Sujet</strong> : ${esc(sujet)}</p>
            <hr />
            <p>${esc(message).replace(/\n/g, "<br />")}</p>
          `,
        });
      } else {
        // Env de dev : logguer sans erreur
        console.info("[contact] E-mail non configuré — message reçu :", {
          nom,
          email,
          sujet,
          message,
        });
      }

      res.status(201).json({ message: "Message reçu" });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
