/**
 * ════════════════════════════════════════════════════════════════════
 *  config/socket.js — ตั้งค่า Socket.io สำหรับการสื่อสารแบบ Real-time
 * ════════════════════════════════════════════════════════════════════
 *
 * Socket.io คืออะไร และทำงานอย่างไร?
 * ─────────────────────────────────────────────────────────────────
 * HTTP ปกติ:  เบราว์เซอร์ "ขอ" → เซิร์ฟเวอร์ "ตอบ" (Request-Response)
 * Socket.io:  เซิร์ฟเวอร์ "ส่ง" ข้อมูลได้ทันทีโดยไม่ต้องรอให้ถูกขอ
 *
 * การไหลของข้อมูลในระบบนี้:
 *   ESP32 → POST /api/upload-snore → Express บันทึก DB
 *         → io.to("user:ID").emit("newSnoreEvent") → React Dashboard อัปเดต
 *
 * Rooms คืออะไร?
 * ─────────────────────────────────────────────────────────────────
 * Socket.io ใช้ "room" เพื่อจัดกลุ่ม socket connections
 * ผู้ใช้แต่ละคนจะอยู่ใน room "user:<ID>" ของตัวเอง
 * ทำให้ส่งข้อมูลได้เฉพาะเจ้าของอุปกรณ์ ไม่ใช่ broadcast ให้ทุกคน
 * ════════════════════════════════════════════════════════════════════
 */

import { Server } from 'socket.io';
import jwt       from 'jsonwebtoken';

/**
 * ติดตั้ง Socket.io เข้ากับ HTTP server ของ Express
 * @param {import('express').Application} app - Express app instance
 * @param {import('http').Server} httpServer   - HTTP server ที่ Express ใช้อยู่
 * @returns {import('socket.io').Server}
 */
export const setupSocket = (app, httpServer) => {

  const io = new Server(httpServer, {
    cors: {
      // origin: true = ส่งคืน Origin ของผู้ขอกลับไปเสมอ
      // ปลอดภัยสำหรับ LAN ภายในบ้าน (ESP32, โทรศัพท์, เครื่อง dev)
      origin:      true,
      credentials: true,
    },
    // รองรับ WebSocket เป็นหลัก ใช้ polling เป็น fallback
    transports: ['websocket', 'polling'],
  });

  // ── Middleware: ตรวจสอบ JWT ก่อนยอมให้เชื่อมต่อ ────────────────────────────
  // ทำงานเหมือน Express middleware แต่สำหรับ WebSocket
  // ถ้า token ไม่ถูกต้อง socket จะถูกปฏิเสธการเชื่อมต่อทันที
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('ต้องการ Token สำหรับการยืนยันตัวตน'));

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      // แนบ userId ไว้กับ socket object สำหรับใช้ใน connection handler
      socket.userId = payload.userId;
      next();
    } catch {
      next(new Error('Token ไม่ถูกต้องหรือหมดอายุ'));
    }
  });

  // ── Connection Handler: จัดการเมื่อผู้ใช้เชื่อมต่อสำเร็จ ────────────────────
  io.on('connection', (socket) => {
    const room = `user:${socket.userId}`;

    // เข้า room ของตัวเอง → io.to(room).emit() จะส่งให้เฉพาะผู้ใช้คนนี้
    socket.join(room);
    console.log(`✅ [Socket] ผู้ใช้ ${socket.userId} เชื่อมต่อแล้ว → room "${room}"`);

    socket.on('disconnect', (reason) => {
      console.log(`⚠️  [Socket] ผู้ใช้ ${socket.userId} ตัดการเชื่อมต่อ (${reason})`);
    });
  });

  // เก็บ io ไว้ใน Express app เพื่อให้ controllers ดึงไปใช้ผ่าน req.app.get('io')
  app.set('io', io);

  return io;
};
