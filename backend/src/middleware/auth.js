/**
 * ════════════════════════════════════════════════════════════════════
 *  middleware/auth.js — ตรวจสอบ JWT Token ก่อนเข้าถึง Protected Routes
 * ════════════════════════════════════════════════════════════════════
 *
 * Middleware คืออะไร?
 * ─────────────────────────────────────────────────────────────────
 * ใน Express, middleware = function ที่ทำงานระหว่าง Request → Response
 * ใช้สำหรับ: Logging, Authentication, Validation, Error Handling ฯลฯ
 *
 * JWT (JSON Web Token) ทำงานอย่างไร?
 * ─────────────────────────────────────────────────────────────────
 * 1. ผู้ใช้ login → เซิร์ฟเวอร์สร้าง JWT ลงนามด้วย secret key
 * 2. Client เก็บ JWT ไว้ใน localStorage
 * 3. ทุก request ถัดไป Client แนบ JWT ใน header: Authorization: Bearer <token>
 * 4. Middleware นี้ตรวจ JWT ว่าถูกต้องและไม่หมดอายุ → แนบ user ใน req
 * 5. Route handler รับ req.user ไปใช้ต่อได้เลย
 * ════════════════════════════════════════════════════════════════════
 */

import jwt    from 'jsonwebtoken';
import { prisma } from '../config/database.js';

/**
 * authenticate — Middleware ที่บังคับให้มี JWT ที่ถูกต้องก่อนเข้า route
 * ถ้า token ไม่ถูกต้อง จะส่ง 401 กลับทันที (ไม่เรียก next)
 */
export const authenticate = async (req, res, next) => {
  const header = req.headers.authorization;

  // ตรวจสอบรูปแบบ header: ต้องขึ้นต้นด้วย "Bearer "
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'ไม่พบ Authorization header หรือรูปแบบไม่ถูกต้อง' });
  }

  const token = header.split(' ')[1]; // ตัด "Bearer " ออก เหลือแค่ token

  try {
    // jwt.verify ถอดรหัส token และตรวจลายเซ็น + อายุของ token
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // ดึงข้อมูล user จาก DB เพื่อให้แน่ใจว่าบัญชียังมีอยู่จริง
    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) return res.status(401).json({ error: 'บัญชีผู้ใช้ไม่มีในระบบแล้ว' });

    req.user = user; // แนบ user object ให้ route handler ใช้ได้ผ่าน req.user
    next();          // ผ่านแล้ว → ส่งต่อให้ route handler ทำงาน
  } catch {
    res.status(401).json({ error: 'Token ไม่ถูกต้องหรือหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  }
};
