import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

/**
 * Sets up Socket.io on the given httpServer.
 *
 * Authentication flow:
 *   1. Client sends JWT in socket.handshake.auth.token
 *   2. Middleware verifies the token and attaches userId to the socket
 *   3. On connect, the socket joins the room  "user:<userId>"
 *
 * Emit flow (Real-time event update):
 *   ESP32  →  POST /api/snore-logs  →  Express saves to DB
 *          →  io.to("user:<id>").emit("newSnoreEvent", payload)
 *          →  React dashboard receives event and updates chart
 *
 * This is NOT continuous audio streaming — only discrete event payloads
 * are emitted after AI analysis completes.
 */
export const setupSocket = (app, httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // ── JWT authentication middleware ──────────────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = payload.userId;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  // ── Connection handler ─────────────────────────────────────────────────────
  io.on('connection', (socket) => {
    const room = `user:${socket.userId}`;
    socket.join(room);
    console.log(`[Socket] User ${socket.userId} connected  →  room "${room}"`);

    socket.on('disconnect', (reason) => {
      console.log(`[Socket] User ${socket.userId} disconnected  (${reason})`);
    });
  });

  // Make `io` accessible from Express routes via req.app.get('io')
  app.set('io', io);

  return io;
};
