import nodemailer, { Transporter } from "nodemailer";
import sgMail from "@sendgrid/mail";

// ---------------------------------------------------------------------------
// Envoi d'e-mails
//   1. SMTP (Nodemailer) si SMTP_HOST est défini
//   2. sinon SendGrid si SENDGRID_API_KEY est une vraie clé ("SG.…")
//   3. sinon : simple log (dev)
// ---------------------------------------------------------------------------

export interface MailOptions {
  to:       string;
  subject:  string;
  text:     string;
  html?:    string;
  replyTo?: string;
}

const SMTP_ENABLED     = !!process.env.SMTP_HOST;
const SENDGRID_ENABLED = !SMTP_ENABLED && (process.env.SENDGRID_API_KEY ?? "").startsWith("SG.");

/** Adresse expéditrice : MAIL_FROM, sinon le compte SMTP, sinon SENDGRID_FROM_EMAIL. */
export const MAIL_FROM =
  process.env.MAIL_FROM ??
  (SMTP_ENABLED ? process.env.SMTP_USER : process.env.SENDGRID_FROM_EMAIL) ??
  "noreply@lesuperprix.com";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    transporter = nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = TLS direct, 587 = STARTTLS
      auth:   process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }
  return transporter;
}

export function isMailConfigured(): boolean {
  return SMTP_ENABLED || SENDGRID_ENABLED;
}

/** Envoie un e-mail. Retourne false si aucun fournisseur n'est configuré. Lève une erreur en cas d'échec d'envoi. */
export async function sendMail(opts: MailOptions): Promise<boolean> {
  if (SMTP_ENABLED) {
    await getTransporter().sendMail({ from: MAIL_FROM, ...opts });
    return true;
  }
  if (SENDGRID_ENABLED) {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY!);
    await sgMail.send({ from: MAIL_FROM, ...opts });
    return true;
  }
  console.info("[Mail] Aucun fournisseur configuré — e-mail non envoyé :", opts.subject, "→", opts.to);
  return false;
}

/** Vérifie la connexion SMTP au démarrage (log uniquement, ne bloque pas). */
export async function verifyMailer(): Promise<void> {
  if (!SMTP_ENABLED) return;
  try {
    await getTransporter().verify();
    console.log(`[Mail] SMTP prêt (${process.env.SMTP_HOST}:${process.env.SMTP_PORT ?? 587}, expéditeur ${MAIL_FROM})`);
  } catch (err) {
    console.error("[Mail] Connexion SMTP impossible :", (err as Error).message);
  }
}
