import sgMail from "@sendgrid/mail";
import AfricasTalking from "africastalking";
import { Queue, Worker } from "bullmq";
import { bullConnection } from "../../config/redis";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OrderNotificationPayload {
  type:
    | "ORDER_CONFIRMED"
    | "ORDER_SHIPPED"
    | "ORDER_DELIVERED"
    | "ORDER_CANCELLED"
    | "RETURN_REQUESTED";
  orderId:      string;
  userName:     string;
  userEmail?:   string;
  userPhone?:   string;
  total:        number;
  deliveryDate?: string;
}

// ---------------------------------------------------------------------------
// Queue BullMQ (optionnel — uniquement si REDIS_URL est configuré)
// ---------------------------------------------------------------------------

const REDIS_ENABLED = !!process.env.REDIS_URL;

export const notificationQueue = REDIS_ENABLED
  ? new Queue("notifications", { connection: bullConnection })
  : null;

// ---------------------------------------------------------------------------
// SMS — Africa's Talking
// ---------------------------------------------------------------------------

function buildSmsText(payload: OrderNotificationPayload): string {
  const totalFmt = `${payload.total.toLocaleString("fr-CI")} FCFA`;
  const ref      = payload.orderId.slice(0, 8).toUpperCase();

  const messages: Record<OrderNotificationPayload["type"], string> = {
    ORDER_CONFIRMED:  `SuperPrix: Commande confirmée! Votre paiement cash de ${totalFmt} sera collecté à la livraison. Réf: ${ref}`,
    ORDER_SHIPPED:    `SuperPrix: Votre commande est en route! Livraison estimée: ${payload.deliveryDate ?? "2-3 jours"}. Préparez ${totalFmt} en espèces.`,
    ORDER_DELIVERED:  `SuperPrix: Commande livrée! Merci pour votre confiance. Payez ${totalFmt} au livreur.`,
    ORDER_CANCELLED:  `SuperPrix: Votre commande a été annulée. Contactez-nous au besoin.`,
    RETURN_REQUESTED: `SuperPrix: Demande de retour reçue. Nous traitons votre dossier sous 48h.`,
  };

  return messages[payload.type];
}

async function sendSMS(phone: string, message: string): Promise<void> {
  try {
    const at = AfricasTalking({
      apiKey:   process.env.AT_API_KEY  ?? "",
      username: process.env.AT_USERNAME ?? "",
    });
    await at.SMS.send({
      to:      [`+225${phone.replace(/^\+225/, "")}`],
      message,
      from:    process.env.AT_SENDER_ID,
    });
  } catch (err) {
    console.error("[Notifications] SMS erreur:", (err as Error).message);
    // Pas de throw — log only
  }
}

// ---------------------------------------------------------------------------
// Email — Sendgrid
// ---------------------------------------------------------------------------

async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  try {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY ?? "");
    await sgMail.send({
      to,
      from:    process.env.SENDGRID_FROM_EMAIL ?? "noreply@superprix.com",
      subject,
      text,
    });
  } catch (err) {
    console.error("[Notifications] Email erreur:", (err as Error).message);
    // Pas de throw — log only
  }
}

// ---------------------------------------------------------------------------
// Worker BullMQ
// ---------------------------------------------------------------------------

export const notificationWorker = REDIS_ENABLED
  ? new Worker(
      "notifications",
      async (job) => {
        const payload = job.data as OrderNotificationPayload;
        const smsText = buildSmsText(payload);
        const subject = `SuperPrix - ${payload.type.replace(/_/g, " ")}`;

        await Promise.all([
          payload.userPhone ? sendSMS(payload.userPhone, smsText)           : Promise.resolve(),
          payload.userEmail ? sendEmail(payload.userEmail, subject, smsText) : Promise.resolve(),
        ]);
      },
      {
        connection:      bullConnection,
        drainDelay:      60,
        stalledInterval: 300_000,
      }
    )
  : null;

if (notificationWorker) {
  notificationWorker.on("error",  (err) => { console.error("[BullMQ] Erreur worker:", err.message); });
  notificationWorker.on("failed", (job, err) => { console.error(`[BullMQ] Job ${job?.id} échoué:`, err.message); });
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

export async function enqueueOrderNotification(
  payload: OrderNotificationPayload
): Promise<void> {
  if (!notificationQueue) {
    console.info("[Notifications] Redis non configuré — notification ignorée");
    return;
  }
  await notificationQueue.add("order-notification", payload, {
    attempts: 3,
    backoff:  { type: "exponential", delay: 5000 },
  });
}
