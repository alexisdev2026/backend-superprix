import "dotenv/config";
import http from "http";
import app from "./app";
import { prisma } from "./config/database";
import { redis } from "./config/redis";
import { initSocket } from "./config/socket";
import { verifyMailer } from "./utils/mailer";

const PORT = Number(process.env.PORT ?? 3001);

async function main() {
  await redis
    .connect()
    .catch(() => console.warn("[Redis] Connexion échouée — continuer sans Redis"));
  await prisma.$connect();
  console.log("[DB] Prisma connecté");

  void verifyMailer(); // log l'état SMTP sans bloquer le démarrage

  const httpServer = http.createServer(app);
  initSocket(httpServer);

  if (process.env.REDIS_URL) {
    const { notificationWorker } = await import("./modules/notifications/service");
    void notificationWorker;
    console.log("[Notifications] Worker BullMQ démarré");
  } else {
    console.warn("[Notifications] REDIS_URL absent — notifications SMS/email désactivées");
  }

  httpServer.listen(PORT, () => {
    console.log(`[Server] SuperPrix API démarré sur http://localhost:${PORT}`);
    console.log(`[Socket] WebSocket disponible sur ws://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("[Fatal]", err);
  process.exit(1);
});
