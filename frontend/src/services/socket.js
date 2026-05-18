/**
 * ════════════════════════════════════════════════════════════════════
 *  services/socket.js — Factory สำหรับสร้าง Socket.io Client
 * ════════════════════════════════════════════════════════════════════
 *
 * ทำไมแยก Socket config ออกมาเป็น Service?
 * ─────────────────────────────────────────────────────────────────
 * - SocketContext.jsx ทำหน้าที่จัดการ "state" (isConnected, lastEvent)
 * - ไฟล์นี้ทำหน้าที่แค่ "สร้าง socket instance" พร้อม config ที่ถูกต้อง
 * - ถ้าอยากเปลี่ยน URL หรือ config → แก้ที่นี่ที่เดียว
 * - SocketContext ไม่ต้องรู้ว่า URL ของ backend คืออะไร
 *
 * Pattern นี้เรียกว่า Factory Function — function ที่ "ผลิต" object ให้
 * ════════════════════════════════════════════════════════════════════
 */

import { io } from 'socket.io-client';

/**
 * สร้าง Socket.io connection ใหม่สำหรับผู้ใช้ที่ login แล้ว
 *
 * @param {string} token - JWT token ที่ได้จาก login (ใช้ยืนยันตัวตนกับ Socket server)
 * @returns {import('socket.io-client').Socket}
 */
export const createSocket = (token) => {
  // อ่าน backend URL จาก environment variable
  // '/' หมายถึง ใช้ Vite proxy (ค่า default สำหรับ dev บนเครื่องเดียวกัน)
  const backendUrl = import.meta.env.VITE_BACKEND_URL || '/';

  return io(backendUrl, {
    auth: { token },                        // ส่ง JWT ไปพร้อม handshake เพื่อ authenticate
    transports: ['websocket', 'polling'],   // ลอง WebSocket ก่อน ถ้าไม่ได้ใช้ HTTP polling
    reconnectionAttempts: 8,                // พยายามเชื่อมต่อใหม่สูงสุด 8 ครั้ง
    reconnectionDelay:    2000,             // รอ 2 วินาทีก่อนลองใหม่แต่ละครั้ง
  });
};
