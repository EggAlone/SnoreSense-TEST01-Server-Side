/**
 * ════════════════════════════════════════════════════════════════════
 *  routes/apiRoutes.js — แผนที่ URL ทั้งหมดของแอปพลิเคชัน
 * ════════════════════════════════════════════════════════════════════
 *
 * ไฟล์นี้ทำหน้าที่ "นำทาง" เท่านั้น:
 *   URL + HTTP Method → Middleware → Handler (Controller)
 *
 * หลักการ Single Responsibility:
 * ─────────────────────────────────────────────────────────────────
 * Route file = รู้แค่ว่า URL ไหน → ทำอะไร
 * Controller = รู้วิธีทำงานนั้นจริงๆ
 *
 * ส่วนประกอบ Route ทั้งหมด:
 *   /auth/*         ← ลงทะเบียน / เข้าสู่ระบบ / ดึงข้อมูลตัวเอง
 *   /users/*        ← จัดการ profile และอุปกรณ์ ESP32
 *   /sessions/*     ← บันทึก session การนอนหลับ
 *   /snore-logs/*   ← ประวัติการแจ้งเตือน + สถิติต่างๆ
 *   /upload-snore   ← ESP32 อัปโหลดไฟล์ .wav (ผ่าน audioController)
 * ════════════════════════════════════════════════════════════════════
 */

import express    from 'express';
import rateLimit  from 'express-rate-limit';
import bcrypt     from 'bcryptjs';
import jwt        from 'jsonwebtoken';
import path       from 'path';
import fs         from 'fs';

import { prisma }         from '../config/database.js';
import { authenticate }   from '../middleware/auth.js';
import { parseAudioFile, uploadAudio, saveSnoreLog, AUDIO_DIR, normalizeMac } from '../controllers/audioController.js';

const router = express.Router();

// ════════════════════════════════════════════════════════════════════
//  Rate Limiters — ป้องกัน Brute-force และการส่งข้อมูลเกินขีดจำกัด
// ════════════════════════════════════════════════════════════════════

// สำหรับ endpoint login/register: จำกัดไว้ 20 ครั้งต่อ 15 นาที
// ป้องกัน brute-force การเดารหัสผ่าน
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      20,
  standardHeaders: true,
  legacyHeaders:   false,
  message:  { error: 'คำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง' },
});

// สำหรับ ESP32 ที่อัปโหลดไฟล์เสียง: 120 ครั้ง/นาที
const hardwareLimiter = rateLimit({
  windowMs: 60 * 1000,
  max:      120,
  standardHeaders: true,
  legacyHeaders:   false,
  message:  { error: 'อัปโหลดเร็วเกินไป กรุณาลดความถี่การส่ง' },
});

// ── Helper: สร้าง JWT token จาก userId ─────────────────────────────────────
// expiresIn: '7d' = token หมดอายุใน 7 วัน ผู้ใช้ต้อง login ใหม่หลังจากนั้น
const signToken = (userId) =>
  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });

// ── ฟิลด์ที่ return กลับไปให้ client เสมอ (ไม่รวม passwordHash) ────────────
const PROFILE_FIELDS = {
  id: true, name: true, email: true,
  age: true, weight: true, espDeviceId: true, createdAt: true,
};

// ── Helper: คำนวณ riskLevel ที่สูงที่สุดจากหลาย logs ───────────────────────
const RISK_ORDER   = { NORMAL: 0, WARNING: 1, HIGH_RISK: 2 };
const highestRisk  = (logs) =>
  logs.reduce(
    (max, l) => RISK_ORDER[l.riskLevel] > RISK_ORDER[max] ? l.riskLevel : max,
    'NORMAL'
  );

// ════════════════════════════════════════════════════════════════════
//  Auth Routes — /api/auth/*
//  ไม่ต้องการ JWT (เป็น endpoint สำหรับสร้าง/ยืนยัน token)
// ════════════════════════════════════════════════════════════════════

// POST /api/auth/register — สมัครสมาชิก
router.post('/auth/register', authLimiter, async (req, res) => {
  const { email, name, password, espDeviceId, age, weight } = req.body;

  if (!email || !name || !password)
    return res.status(400).json({ error: 'กรุณากรอกชื่อ อีเมล และรหัสผ่าน' });
  if (password.length < 6)
    return res.status(400).json({ error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });

  // bcrypt.hash(password, 12) = เข้ารหัสรหัสผ่านด้วย cost factor 12
  // ยิ่ง cost factor สูง ยิ่งปลอดภัย แต่ใช้เวลา hash นานขึ้น
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      age:         age         != null ? Number(age)    : null,
      weight:      weight      != null ? Number(weight) : null,
      espDeviceId: normalizeMac(espDeviceId) || null,  // normalize MAC ก่อนเก็บ
    },
    select: PROFILE_FIELDS,
  });

  res.status(201).json({ token: signToken(user.id), user });
});

// POST /api/auth/login — เข้าสู่ระบบ
router.post('/auth/login', authLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'กรุณากรอกอีเมลและรหัสผ่าน' });

  const user = await prisma.user.findUnique({ where: { email } });

  // bcrypt.compare ตรวจสอบรหัสผ่านโดยเปรียบเทียบกับ hash ในฐานข้อมูล
  // ไม่ได้เก็บรหัสผ่านจริงไว้เลย → ปลอดภัยกว่ามาก
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });

  res.json({
    token: signToken(user.id),
    user:  { id: user.id, name: user.name, email: user.email, age: user.age, weight: user.weight, espDeviceId: user.espDeviceId },
  });
});

// GET /api/auth/me — ดึงข้อมูลผู้ใช้ปัจจุบัน (ต้องมี JWT)
router.get('/auth/me', authenticate, (req, res) => {
  const { id, name, email, age, weight, espDeviceId } = req.user;
  res.json({ id, name, email, age, weight, espDeviceId });
});

// ════════════════════════════════════════════════════════════════════
//  User Routes — /api/users/*
//  ทุก endpoint ต้องผ่าน authenticate middleware ก่อน
// ════════════════════════════════════════════════════════════════════

// GET /api/users/me — ดึง profile เต็ม
router.get('/users/me', authenticate, (req, res) => {
  const { id, name, email, age, weight, espDeviceId, createdAt } = req.user;
  res.json({ id, name, email, age, weight, espDeviceId, createdAt });
});

// PUT /api/users/me — แก้ไข profile
router.put('/users/me', authenticate, async (req, res) => {
  const { name, age, weight } = req.body;

  if (name !== undefined && !String(name).trim())
    return res.status(400).json({ error: 'ชื่อไม่สามารถเว้นว่างได้' });
  if (age !== undefined && age !== null) {
    const n = Number(age);
    if (isNaN(n) || n < 1 || n > 120)
      return res.status(400).json({ error: 'อายุต้องเป็นตัวเลขระหว่าง 1–120 ปี' });
  }
  if (weight !== undefined && weight !== null) {
    const n = Number(weight);
    if (isNaN(n) || n < 1 || n > 500)
      return res.status(400).json({ error: 'น้ำหนักต้องเป็นตัวเลขที่ถูกต้อง (กิโลกรัม)' });
  }

  const data = {};
  if (name   !== undefined) data.name   = String(name).trim();
  if (age    !== undefined) data.age    = age    != null ? Number(age)    : null;
  if (weight !== undefined) data.weight = weight != null ? Number(weight) : null;

  const user = await prisma.user.update({
    where: { id: req.user.id }, data, select: PROFILE_FIELDS,
  });
  res.json(user);
});

// POST /api/users/device — ผูกอุปกรณ์ ESP32 เข้ากับบัญชี
router.post('/users/device', authenticate, async (req, res) => {
  // normalize เพื่อให้ MAC ใน DB อยู่ในรูปแบบเดียวกับที่ ESP32 ส่งมา
  const espDeviceId = normalizeMac(req.body.espDeviceId);
  if (!espDeviceId)
    return res.status(400).json({ error: 'กรุณากรอกรหัสอุปกรณ์ ESP32' });

  // ตรวจสอบว่า MAC Address นี้ถูกใช้งานโดยบัญชีอื่นหรือไม่ (case-insensitive)
  const conflict = await prisma.user.findFirst({
    where: { espDeviceId: { equals: espDeviceId, mode: 'insensitive' } },
  });
  if (conflict && conflict.id !== req.user.id)
    return res.status(409).json({ error: 'รหัสอุปกรณ์นี้ถูกเชื่อมต่อกับบัญชีอื่นแล้ว' });

  const user = await prisma.user.update({
    where: { id: req.user.id }, data: { espDeviceId }, select: PROFILE_FIELDS,
  });
  res.json(user);
});

// ════════════════════════════════════════════════════════════════════
//  Session Routes — /api/sessions/*
//  Session = ช่วงเวลาการนอนหลับหนึ่งคืน
// ════════════════════════════════════════════════════════════════════

// POST /api/sessions/start — ESP32 เริ่มบันทึก session
router.post('/sessions/start', async (req, res) => {
  const { deviceId, startTime } = req.body;
  const mac = normalizeMac(deviceId);
  const user = await prisma.user.findFirst({
    where: { espDeviceId: { equals: mac, mode: 'insensitive' } },
  });
  if (!user) return res.status(404).json({ error: 'ไม่พบอุปกรณ์ในระบบ' });

  const session = await prisma.sleepSession.create({
    data: { userId: user.id, startTime: new Date(startTime) },
  });
  res.status(201).json(session);
});

// PUT /api/sessions/:id/end — สิ้นสุด session และคำนวณสรุป
router.put('/sessions/:id/end', authenticate, async (req, res) => {
  const session = await prisma.sleepSession.findUnique({
    where:   { id: Number(req.params.id) },
    include: { snoreLogs: true },
  });
  if (!session)                       return res.status(404).json({ error: 'ไม่พบ session' });
  if (session.userId !== req.user.id) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง' });

  const endTime      = new Date(req.body.endTime || Date.now());
  const totalMinutes = Math.round((endTime - session.startTime) / 60000);
  const totalSnoreMin = Math.round(
    session.snoreLogs.reduce((s, l) => s + l.durationSeconds, 0) / 60
  );

  const updated = await prisma.sleepSession.update({
    where: { id: session.id },
    data:  { endTime, totalMinutes, totalSnoreMin, overallRisk: highestRisk(session.snoreLogs) },
  });
  res.json(updated);
});

// GET /api/sessions — ประวัติ session (paginated)
router.get('/sessions', authenticate, async (req, res) => {
  const page  = Math.max(1, Number(req.query.page)  || 1);
  const limit = Math.min(50, Number(req.query.limit) || 10);

  const [sessions, total] = await Promise.all([
    prisma.sleepSession.findMany({
      where:   { userId: req.user.id },
      orderBy: { startTime: 'desc' },
      include: { _count: { select: { snoreLogs: true } } },
      skip:    (page - 1) * limit,
      take:    limit,
    }),
    prisma.sleepSession.count({ where: { userId: req.user.id } }),
  ]);
  res.json({ sessions, total, page, limit });
});

// GET /api/sessions/:id — session เดี่ยวพร้อม logs ทั้งหมด
router.get('/sessions/:id', authenticate, async (req, res) => {
  const session = await prisma.sleepSession.findUnique({
    where:   { id: Number(req.params.id) },
    include: { snoreLogs: { orderBy: { recordedAt: 'asc' } } },
  });
  if (!session)                       return res.status(404).json({ error: 'ไม่พบ session' });
  if (session.userId !== req.user.id) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง' });
  res.json(session);
});

// ════════════════════════════════════════════════════════════════════
//  Snore Log Routes — /api/snore-logs/*
//  ส่วนใหญ่เป็น GET สำหรับ Dashboard แสดงสถิติ
// ════════════════════════════════════════════════════════════════════

// GET /api/snore-logs/tonight — สรุปข้อมูลคืนนี้ (20:00 → 12:00 วันถัดไป)
router.get('/snore-logs/tonight', authenticate, async (req, res) => {
  const windowStart = new Date();
  windowStart.setHours(20, 0, 0, 0);
  const windowEnd = new Date(windowStart);
  windowEnd.setDate(windowEnd.getDate() + 1);
  windowEnd.setHours(12, 0, 0, 0);

  const logs = await prisma.snoreLog.findMany({
    where:   { userId: req.user.id, recordedAt: { gte: windowStart, lte: windowEnd } },
    orderBy: { recordedAt: 'asc' },
  });

  const totalSnoreSeconds = logs.reduce((s, l) => s + l.durationSeconds, 0);
  res.json({
    logs,
    totalSnoreSeconds,
    totalSnoreMinutes: Math.round(totalSnoreSeconds / 60),
    highestRisk:       highestRisk(logs),
    eventCount:        logs.length,
  });
});

// GET /api/snore-logs/weekly — สรุปรายวัน 7 วันย้อนหลัง
router.get('/snore-logs/weekly', authenticate, async (req, res) => {
  const days = await Promise.all(
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      const end = new Date(d);
      end.setHours(23, 59, 59, 999);
      return { d, end };
    }).map(async ({ d, end }) => {
      const logs = await prisma.snoreLog.findMany({
        where: { userId: req.user.id, recordedAt: { gte: d, lte: end } },
      });
      return {
        date:              d.toISOString().split('T')[0],
        day:               d.toLocaleDateString('en-US', { weekday: 'short' }),
        totalSnoreMinutes: Math.round(logs.reduce((s, l) => s + l.durationSeconds, 0) / 60),
        riskLevel:         highestRisk(logs),
        eventCount:        logs.length,
      };
    })
  );
  res.json(days);
});

// GET /api/snore-logs/volume-histogram — สถิติระดับเสียงแบ่งเป็น bucket
router.get('/snore-logs/volume-histogram', authenticate, async (req, res) => {
  const period = req.query.period || 'weekly';
  const now    = new Date();
  const start  = new Date(now);

  if      (period === 'yearly')  start.setFullYear(start.getFullYear() - 1);
  else if (period === 'monthly') start.setMonth(start.getMonth() - 1);
  else                           start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);

  const logs = await prisma.snoreLog.findMany({
    where: { userId: req.user.id, recordedAt: { gte: start }, volumeLevel: { not: null } },
  });

  const buckets = {
    low:    { label: 'เบา',     range: '< 50 dB',  count: 0, totalSeconds: 0 },
    medium: { label: 'ปานกลาง', range: '50–70 dB', count: 0, totalSeconds: 0 },
    high:   { label: 'ดัง',     range: '> 70 dB',  count: 0, totalSeconds: 0 },
  };

  for (const log of logs) {
    const v = log.volumeLevel;
    if      (v < 50) { buckets.low.count++;    buckets.low.totalSeconds    += log.durationSeconds; }
    else if (v < 70) { buckets.medium.count++; buckets.medium.totalSeconds += log.durationSeconds; }
    else             { buckets.high.count++;   buckets.high.totalSeconds   += log.durationSeconds; }
  }

  const data = Object.entries(buckets).map(([key, b]) => ({
    key, label: b.label, range: b.range, count: b.count,
    totalMinutes: Math.round(b.totalSeconds / 60),
  }));

  res.json({ period, start: start.toISOString(), data });
});

// GET /api/snore-logs — รายการ logs (paginated, รองรับ ?order=asc สำหรับกราฟ)
// Logs ผูกกับ userId ซึ่งผูกกับ espDeviceId แบบ 1-to-1 → ข้อมูลไม่รั่วไหลข้ามผู้ใช้
// espDeviceId ถูกส่งคืนระดับ root เพราะค่าเดียวกันสำหรับทุก log ของผู้ใช้
router.get('/snore-logs', authenticate, async (req, res) => {
  const page  = Math.max(1, Number(req.query.page)  || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);
  const order = req.query.order === 'asc' ? 'asc' : 'desc';

  const [logs, total] = await Promise.all([
    prisma.snoreLog.findMany({
      where:   { userId: req.user.id },
      orderBy: { recordedAt: order },
      skip:    (page - 1) * limit,
      take:    limit,
    }),
    prisma.snoreLog.count({ where: { userId: req.user.id } }),
  ]);
  res.json({
    logs,
    total,
    page,
    limit,
    pages:       Math.ceil(total / limit),
    espDeviceId: req.user.espDeviceId,
  });
});

// GET /api/snore-logs/:id — log เดี่ยว
router.get('/snore-logs/:id', authenticate, async (req, res) => {
  const log = await prisma.snoreLog.findUnique({ where: { id: Number(req.params.id) } });
  if (!log)                       return res.status(404).json({ error: 'ไม่พบข้อมูล' });
  if (log.userId !== req.user.id) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง' });
  res.json(log);
});

// DELETE /api/snore-logs/:id — ลบ log + ไฟล์เสียงในดิสก์
// path.basename ป้องกัน path traversal attack จาก audioFileUrl ที่อาจถูก manipulate
router.delete('/snore-logs/:id', authenticate, async (req, res) => {
  const id  = Number(req.params.id);
  const log = await prisma.snoreLog.findUnique({ where: { id } });

  if (!log)                       return res.status(404).json({ error: 'ไม่พบข้อมูล' });
  if (log.userId !== req.user.id) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง' });

  if (log.audioFileUrl) {
    const filename = path.basename(log.audioFileUrl);
    fs.promises.unlink(path.join(AUDIO_DIR, filename)).catch(() => {});
  }

  await prisma.snoreLog.delete({ where: { id } });
  res.status(204).end();
});

// ════════════════════════════════════════════════════════════════════
//  Pending Devices — Auto-Discovery flow
//  ESP32 ประกาศตัวเองผ่าน MQTT 'snoresense/discovery'
//  Subscriber เก็บลง PendingDevice → ผู้ใช้ที่ login แล้วเรียก endpoint
//  ด้านล่างเพื่อดู/อ้างสิทธิ์อุปกรณ์
// ════════════════════════════════════════════════════════════════════

// GET /api/pending-devices — ดูอุปกรณ์ที่ประกาศตัวเองแต่ยังไม่มีเจ้าของ
router.get('/pending-devices', authenticate, async (_req, res) => {
  const devices = await prisma.pendingDevice.findMany({
    orderBy: [{ online: 'desc' }, { lastSeenAt: 'desc' }],
  });
  res.json(devices);
});

// POST /api/pending-devices/:mac/claim — user ปัจจุบันอ้างสิทธิ์อุปกรณ์
router.post('/pending-devices/:mac/claim', authenticate, async (req, res) => {
  const mac = normalizeMac(req.params.mac);
  if (!mac) return res.status(400).json({ error: 'รูปแบบ MAC Address ไม่ถูกต้อง' });

  const pending = await prisma.pendingDevice.findUnique({ where: { mac } });
  if (!pending) return res.status(404).json({ error: 'ไม่พบอุปกรณ์ในรายการรออ้างสิทธิ์' });

  // ตรวจว่า MAC นี้ยังไม่ถูก user อื่นอ้างสิทธิ์ไปก่อน (case-insensitive)
  const conflict = await prisma.user.findFirst({
    where: { espDeviceId: { equals: mac, mode: 'insensitive' } },
  });
  if (conflict) {
    // ลบจาก pending เพราะเป็นข้อมูล stale
    await prisma.pendingDevice.delete({ where: { mac } }).catch(() => {});
    return res.status(409).json({ error: 'อุปกรณ์นี้ถูกอ้างสิทธิ์โดยบัญชีอื่นแล้ว' });
  }

  // ผูก MAC → user.espDeviceId + ลบ row pending ในธุรกรรมเดียวกัน
  const [updatedUser] = await prisma.$transaction([
    prisma.user.update({
      where:  { id: req.user.id },
      data:   { espDeviceId: mac },
      select: { id: true, name: true, email: true, espDeviceId: true },
    }),
    prisma.pendingDevice.delete({ where: { mac } }),
  ]);

  res.json({ ok: true, user: updatedUser });
});

// DELETE /api/pending-devices/:mac — ลบรายการ pending (สำหรับ admin/cleanup)
router.delete('/pending-devices/:mac', authenticate, async (req, res) => {
  const mac = normalizeMac(req.params.mac);
  if (!mac) return res.status(400).json({ error: 'รูปแบบ MAC Address ไม่ถูกต้อง' });

  await prisma.pendingDevice.delete({ where: { mac } }).catch(() => {});
  res.status(204).end();
});

// ════════════════════════════════════════════════════════════════════
//  Hardware Routes — ไม่ต้องการ JWT (ESP32 ไม่มี session)
//  ใช้ Controller แยกเพื่อจัดการ Logic ที่ซับซ้อน
// ════════════════════════════════════════════════════════════════════

// POST /api/snore-logs — ESP32+AI ส่งข้อมูลครบ (มีผลวิเคราะห์)
router.post('/snore-logs', hardwareLimiter, parseAudioFile, saveSnoreLog);

// POST /api/upload-snore — ESP32 ง่ายส่งแค่ .wav + volumeLevel
router.post('/upload-snore', hardwareLimiter, parseAudioFile, uploadAudio);

export default router;
