import { Server as HttpServer } from "http";
import { Server as SocketServer, Socket } from "socket.io";
import { verifyAccess } from "../utils/jwt";

export let io: SocketServer;

export interface ChatMessage {
  id:         string;
  roomId:     string;
  senderId:   string;
  senderName: string;
  role:       "USER" | "SUPPORT" | "VENDOR" | "GUEST" | "ADMIN";
  text:       string;
  timestamp:  string;
}

// In-memory store: messages et labels par salle
const roomMessages = new Map<string, ChatMessage[]>();
const roomLabels   = new Map<string, string>();
const MAX_HISTORY  = 100;

function addToRoom(roomId: string, msg: ChatMessage) {
  const msgs = roomMessages.get(roomId) ?? [];
  msgs.push(msg);
  if (msgs.length > MAX_HISTORY) msgs.shift();
  roomMessages.set(roomId, msgs);
}

export function initSocket(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin:      process.env.FRONTEND_URL ?? "http://localhost:3000",
      credentials: true,
      methods:     ["GET", "POST"],
    },
    allowEIO3: true,
    pingTimeout:  60_000,
    pingInterval: 25_000,
  });

  // Middleware auth — guest autorisé
  io.use((socket: Socket, next) => {
    const token    = socket.handshake.auth?.token    as string | undefined;
    const authName = socket.handshake.auth?.name     as string | undefined;
    if (token) {
      try {
        const payload = verifyAccess(token);
        socket.data.userId   = payload.userId;
        socket.data.role     = payload.role;
        socket.data.userName = authName?.trim() || "Utilisateur";
      } catch {
        socket.data.userId   = `guest-${socket.id}`;
        socket.data.role     = "GUEST";
        socket.data.userName = authName?.trim() || "Visiteur";
      }
    } else {
      socket.data.userId   = `guest-${socket.id}`;
      socket.data.role     = "GUEST";
      socket.data.userName = authName?.trim() || "Visiteur";
    }
    next();
  });

  io.on("connection", (socket: Socket) => {
    const userId   = socket.data.userId   as string;
    const role     = socket.data.role     as string;
    const userName = socket.data.userName as string;

    // Informer le client de son identité côté serveur
    socket.emit("connected_as", { userId, userName, role });

    // Rejoindre une salle
    socket.on("join_room", (roomId: string) => {
      socket.join(roomId);
      socket.data.currentRooms = [...(socket.data.currentRooms ?? []), roomId];

      // Notifier les autres membres de la salle
      socket.to(roomId).emit("user_joined", { userId, userName, role, roomId, timestamp: new Date().toISOString() });

      // Client rejoint sa salle support → notifier admins + enregistrer label
      if (roomId.startsWith("support-") && role !== "ADMIN") {
        roomLabels.set(roomId, userName);
        io.to("admin-dispatch").emit("new_conversation", {
          roomId, userName, userId, timestamp: new Date().toISOString(),
        });
        // Envoyer l'historique au client s'il y en a
        const history = roomMessages.get(roomId) ?? [];
        if (history.length > 0) {
          socket.emit("room_history", { roomId, messages: history });
        }
      }

      // Admin rejoint admin-dispatch → envoyer toutes les conversations actives
      if (roomId === "admin-dispatch") {
        const convs = Array.from(roomLabels.entries())
          .filter(([r]) => r.startsWith("support-"))
          .map(([r, label]) => ({
            roomId:   r,
            userName: label,
            messages: roomMessages.get(r) ?? [],
          }));
        if (convs.length > 0) {
          socket.emit("conversation_list", convs);
        }
      }

      // Admin rejoint une salle support → lui envoyer l'historique
      if (roomId.startsWith("support-") && role === "ADMIN") {
        const history = roomMessages.get(roomId) ?? [];
        if (history.length > 0) {
          socket.emit("room_history", { roomId, messages: history });
        }
      }
    });

    // Message entrant
    socket.on("message", (payload: { text: string; roomId: string }) => {
      if (!payload.text?.trim() || !payload.roomId) return;

      const msg: ChatMessage = {
        id:         `${userId}-${Date.now()}`,
        roomId:     payload.roomId,
        senderId:   userId,
        senderName: userName,
        role:       role as ChatMessage["role"],
        text:       payload.text.trim().slice(0, 500),
        timestamp:  new Date().toISOString(),
      };

      // Persister dans l'historique
      addToRoom(payload.roomId, msg);

      // Diffuser à la salle
      io.to(payload.roomId).emit("message", msg);

      // Si message client → notifier aussi admin-dispatch
      if (role !== "ADMIN") {
        io.to("admin-dispatch").emit("message", msg);
      }
    });

    // Indicateur de frappe
    socket.on("typing", (payload: { roomId: string; isTyping: boolean }) => {
      socket.to(payload.roomId).emit("typing", { userId, userName, isTyping: payload.isTyping });
    });

    // Quitter la salle explicitement
    socket.on("leave_room", (roomId: string) => {
      socket.leave(roomId);
      socket.to(roomId).emit("user_left", { userId, userName, roomId, timestamp: new Date().toISOString() });
    });

    socket.on("disconnect", () => {
      const rooms = (socket.data.currentRooms ?? []) as string[];
      for (const roomId of rooms) {
        if (roomId.startsWith("support-")) {
          socket.to(roomId).emit("user_left", { userId, userName, roomId, timestamp: new Date().toISOString() });
          if (role !== "ADMIN") {
            io.to("admin-dispatch").emit("user_left", { userId, userName, roomId, timestamp: new Date().toISOString() });
          }
        }
      }
    });
  });

  console.log("[Socket.io] Initialisé");
  return io;
}
