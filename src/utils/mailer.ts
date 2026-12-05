import nodemailer, { Transporter } from "nodemailer";

// ---------------------------------------------------------------------------
// Envoi d'e-mails via SMTP (Nodemailer)
//   - actif si SMTP_HOST est défini, sinon simple log (dev)
//   - SMTP_HOST doit correspondre au certificat TLS du serveur
//     (LWS : mail01.lwspanel.com, et non mail.lesuperprix.com)
// ---------------------------------------------------------------------------

export interface MailOptions {
  to:       string;
  subject:  string;
  text:     string;
  html?:    string;
  replyTo?: string;
}

const SMTP_ENABLED = !!process.env.SMTP_HOST;

/** Adresse expéditrice : MAIL_FROM, sinon le compte SMTP. */
export const MAIL_FROM =
  process.env.MAIL_FROM ?? process.env.SMTP_USER ?? "noreply@lesuperprix.com";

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
      // Échoue vite si le serveur est injoignable (ex. SMTP bloqué chez l'hébergeur)
      connectionTimeout: 10_000,
      greetingTimeout:   10_000,
      socketTimeout:     20_000,
    });
  }
  return transporter;
}

export function isMailConfigured(): boolean {
  return SMTP_ENABLED;
}

/** Envoie un e-mail. Retourne false si SMTP n'est pas configuré. Lève une erreur en cas d'échec d'envoi. */
export async function sendMail(opts: MailOptions): Promise<boolean> {
  if (!SMTP_ENABLED) {
    console.info("[Mail] SMTP non configuré — e-mail non envoyé :", opts.subject, "→", opts.to);
    return false;
  }
  await getTransporter().sendMail({ from: MAIL_FROM, ...opts });
  return true;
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
