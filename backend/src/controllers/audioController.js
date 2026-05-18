/**
 * ════════════════════════════════════════════════════════════════════
 *  controllers/audioController.js — Business Logic สำหรับการบันทึกเสียงกรน
 * ════════════════════════════════════════════════════════════════════
 *
 * Controller คืออะไร?
 * ─────────────────────────────────────────────────────────────────
 * Controller เป็นชั้นที่รับผิดชอบ "Business Logic" — คือ
 * "สิ่งที่ต้องทำ" หลังจากได้รับ request แล้ว
 *
 * ไฟล์นี้จัดการ 2 กระบวนการ:
 *
 * 1. uploadAudio  → รับไฟล์ .wav จาก ESP32 + บันทึก DB + แจ้งเตือน Dashboard
 * 2. saveSnoreLog → รับข้อมูลครบจาก ESP32+AI (มี aiAnalysis) + บันทึก DB + แจ้งเตือน
 *
 * ทำไมแยก Controller ออกจาก Route?
 * ─────────────────────────────────────────────────────────────────
 * - Routes ทำหน้าที่แค่ "นำทาง" (URL → function)
 * - Controllers ทำหน้าที่ "ประมวลผล" (logic, DB, response)
 * - แยกกันแล้วแก้ไขง่ายขึ้น ทดสอบได้อิสระ
 * ════════════════════════════════════════════════════════════════════
 */

import multer from 'multer';
import path   from 'path';
import fs     from 'fs';
import crypto from 'crypto';
import { prisma } from '../config/database.js';

// ── ตำแหน่งบันทึกไฟล์เสียง ─────────────────────────────────────────────────
// process.env.UPLOAD_DIR ช่วยให้เปลี่ยน path ได้จาก .env โดยไม่ต้องแก้โค้ด
// Export เพื่อให้ DELETE handler ใน apiRoutes.js ใช้ path เดียวกันได้
export const AUDIO_DIR = process.env.UPLOAD_DIR || './storage/audios';

// สร้างโฟลเดอร์อัตโนมัติถ้ายังไม่มี (recursive = สร้าง parent folder ด้วย)
if (!fs.existsSync(AUDIO_DIR)) fs.mkdirSync(AUDIO_DIR, { recursive: true });

// ── Multer Storage: กำหนดวิธีบันทึกไฟล์ที่ได้รับ ────────────────────────────
// multer เป็น middleware สำหรับรับ multipart/form-data (ไฟล์ + ข้อความในฟอร์มเดียวกัน)
const storage = multer.diskStorage({
  // กำหนด folder ปลายทาง
  destination: (_req, _file, cb) => cb(null, AUDIO_DIR),

  // กำหนดชื่อไฟล์: timestamp + random suffix + "snore" + นามสกุลเดิม
  // เช่น: 1710000000000-a3f9c2b8-snore.wav
  // เพิ่ม random suffix 8 ตัวอักษร (hex) ป้องกันชื่อซ้ำกรณีอุปกรณ์ ESP32 หลายตัว
  // อัปโหลดในเวลาเดียวกัน (millisecond เดียวกัน)
  filename: (_req, file, cb) => {
    const ext     = path.extname(file.originalname).toLowerCase() || '.wav';
    const suffix  = crypto.randomBytes(4).toString('hex');
    cb(null, `${Date.now()}-${suffix}-snore${ext}`);
  },
});

// ── Multer Instance พร้อม Validation ────────────────────────────────────────
export const parseAudioFile = multer({
  storage,
  // fileFilter ตรวจสอบนามสกุลไฟล์ก่อนบันทึก
  fileFilter: (_req, file, cb) => {
    const allowed = ['.wav', '.mp3', '.ogg'];
    const ok = allowed.includes(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('รองรับเฉพาะไฟล์เสียง (.wav, .mp3, .ogg) เท่านั้น'), ok);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // จำกัดขนาดไฟล์ไว้ที่ 10 MB
}).single('audio'); // 'audio' คือ field name ที่ ESP32 ใช้ส่งไฟล์มา

// ── Helper: ประเมินระดับความเสี่ยงจากระดับเสียง ────────────────────────────
// ใช้แทน AI ในกรณีที่ไม่มีผลการวิเคราะห์
const riskFromVolume = (db) => {
  if (db == null) return 'NORMAL';
  if (db >= 70)  return 'HIGH_RISK';
  if (db >= 50)  return 'WARNING';
  return 'NORMAL';
};

// ── Helper: ประมาณความยาวเสียงจากขนาดไฟล์ WAV ──────────────────────────────
// สูตร: ขนาดไฟล์ (bytes) ÷ (44100 Hz × 2 bytes/sample) ≈ วินาที
// ใช้เมื่อ ESP32 ไม่ได้ส่ง durationSeconds มา
const estimateDuration = (fileSizeBytes) =>
  Math.max(1, Math.round(fileSizeBytes / 88200));

// ── Helper: ลบไฟล์ที่ไม่ได้ใช้ออกเพื่อป้องกัน disk เต็ม ─────────────────────
const cleanupFile = (filepath) => {
  if (filepath) fs.promises.unlink(filepath).catch(() => {});
};

// ── Helper: Sanitize MAC address ที่รับเข้ามา ─────────────────────────────
// multipart parser บางตัวอาจหลงเหลือ \r \n หรือช่องว่างหลังค่า
// ESP32 firmware ส่ง MAC เป็นตัวพิมพ์ใหญ่จาก WiFi.macAddress() เสมอ
// แต่ผู้ใช้บางคนอาจกรอกในหน้า /settings เป็นตัวพิมพ์เล็ก
// .trim() ตัด whitespace + \r\n ที่ซ่อนอยู่
// .toUpperCase() บังคับให้รูปแบบเป็นมาตรฐานเดียว
export const normalizeMac = (raw) => {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase();
};

// ── Helper: ค้นหา user จาก MAC แบบ case-insensitive ─────────────────────
// ใช้ findFirst + mode: 'insensitive' (PostgreSQL ILIKE) เพื่อให้ match กับ
// ค่าใน DB ได้ไม่ว่าจะเก็บไว้เป็นตัวพิมพ์ใหญ่/เล็ก (defense-in-depth)
// findUnique ใช้ mode: 'insensitive' ไม่ได้ ต้องใช้ findFirst แทน
// export เพื่อให้ services/mqttSubscriber.js เรียกใช้ logic เดียวกันได้
export const findUserByMac = (mac) =>
  prisma.user.findFirst({
    where: { espDeviceId: { equals: mac, mode: 'insensitive' } },
  });

// ── Helper: ประเมินระดับเสี่ยงจากระดับเสียง (export ให้ MQTT path ใช้) ───
//   < 50  → NORMAL
//   50–69 → WARNING
//   ≥ 70  → HIGH_RISK
// แยกออกจากตัวภายในด้านบนเพื่อให้ผู้ใช้ภายนอกเห็น API ที่เสถียร
export { riskFromVolume };

// ════════════════════════════════════════════════════════════════════
//  Handler 1: uploadAudio
//  รับไฟล์ .wav จาก ESP32 แบบง่าย (ไม่มี AI analysis)
//  ใช้กับ: POST /api/upload-snore
// ════════════════════════════════════════════════════════════════════
export const uploadAudio = async (req, res) => {
  const { volumeLevel, durationSeconds } = req.body;

  // ── Step 1: Sanitize MAC ที่รับมาจาก ESP32 ───────────────────────────────
  // อ่านค่า raw ก่อนเพื่อ debug log แสดงสภาพจริง
  const rawMac = req.body.espDeviceId;
  const mac    = normalizeMac(rawMac);

  // ── Step 2: Debug log — เปิดเผย hidden whitespace / case mismatch ────────
  // วงเล็บเหลี่ยม [ ] ทำให้เห็น \r \n หรือช่องว่างหัว/ท้ายชัดเจน
  // hex dump เผยทุก byte ที่อาจมองไม่เห็น (เช่น 0d=\r, 0a=\n, 20=space, c2a0=NBSP)
  console.log(`\n🚨 ESP32 IS SENDING THIS EXACT MAC: [${rawMac}]`);
  console.log(`📏 length=${rawMac?.length ?? 0}  |  hex=${Buffer.from(rawMac ?? '', 'utf8').toString('hex')}`);
  console.log(`🧹 หลัง sanitize (.trim().toUpperCase()): [${mac}]  length=${mac.length}`);

  // ── ตรวจสอบข้อมูลที่จำเป็น ────────────────────────────────────────────────
  if (!req.file) {
    return res.status(400).json({ error: 'กรุณาแนบไฟล์เสียง (.wav) มาด้วย' });
  }
  if (!mac) {
    cleanupFile(req.file.path); // ลบไฟล์ที่บันทึกไปแล้วออกก่อน
    return res.status(400).json({ error: 'กรุณาระบุรหัสอุปกรณ์ ESP32 (espDeviceId)' });
  }

  // URL สำหรับเข้าถึงไฟล์เสียงจากเบราว์เซอร์ (ให้บริการผ่าน /audios/...)
  const audioFileUrl = `/audios/${req.file.filename}`;
  const volFloat     = volumeLevel != null ? parseFloat(volumeLevel) : null;
  const durSeconds   = durationSeconds
    ? parseInt(durationSeconds, 10)
    : estimateDuration(req.file.size);

  try {
    // ── Step 3: Robust query — case-insensitive ──────────────────────────
    // findUserByMac ใช้ findFirst + mode: 'insensitive' (PostgreSQL ILIKE)
    // ทำให้ match สำเร็จไม่ว่า DB จะเก็บไว้เป็น 'AA:BB:..' หรือ 'aa:bb:..'
    const user = await findUserByMac(mac);

    if (!user) {
      console.log(`❌ [upload-snore] ไม่พบ user ที่ผูก MAC '${mac}' กรุณาตรวจหน้า /settings`);
      cleanupFile(req.file.path); // อุปกรณ์ไม่ได้ลงทะเบียน → ลบไฟล์ทิ้ง
      return res.status(404).json({
        error: 'ไม่พบอุปกรณ์นี้ในระบบ กรุณาเชื่อมต่ออุปกรณ์ในหน้าการตั้งค่าก่อน',
      });
    }
    console.log(`✅ [upload-snore] พบเจ้าของ: userId=${user.id}, espDeviceId='${user.espDeviceId}'`);

    // ── บันทึก SnoreLog ลงฐานข้อมูล ──────────────────────────────────────────
    const log = await prisma.snoreLog.create({
      data: {
        userId:          user.id,
        recordedAt:      new Date(),
        durationSeconds: durSeconds,
        riskLevel:       riskFromVolume(volFloat), // ประเมินระดับเสี่ยงจากระดับเสียง
        volumeLevel:     volFloat,
        audioFileUrl,
        confidenceScore: null, // ยังไม่มีการวิเคราะห์ AI
        aiAnalysis:      null,
        sessionId:       null,
      },
    });

    // ── ส่ง event แบบเรียลไทม์ไปยัง Dashboard ──────────────────────────────
    // io.to(room).emit() ส่งข้อมูลเฉพาะห้องของเจ้าของอุปกรณ์
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${user.id}`).emit('newSnoreEvent', {
        id:              log.id,
        recordedAt:      log.recordedAt,
        durationSeconds: log.durationSeconds,
        riskLevel:       log.riskLevel,
        volumeLevel:     log.volumeLevel,
        audioFileUrl:    log.audioFileUrl,
      });
    }

    return res.status(201).json({
      message:   'บันทึกข้อมูลการแจ้งเตือนการนอนหลับเรียบร้อยแล้ว',
      logId:     log.id,
      audioUrl:  audioFileUrl,
      riskLevel: log.riskLevel,
    });

  } catch (err) {
    console.error('❌ [audioController.uploadAudio]', err.message);
    cleanupFile(req.file.path); // DB ล้มเหลว → ลบไฟล์ที่บันทึกไปแล้วออก
    return res.status(500).json({ error: 'เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง' });
  }
};

// ════════════════════════════════════════════════════════════════════
//  Handler 2: saveSnoreLog
//  รับข้อมูลครบจาก ESP32+AI (มีผล aiAnalysis, riskLevel จากโมเดล)
//  ใช้กับ: POST /api/snore-logs
// ════════════════════════════════════════════════════════════════════
export const saveSnoreLog = async (req, res) => {
  const {
    recordedAt,
    durationSeconds,
    riskLevel,
    confidenceScore,
    aiAnalysis,
    sessionId,
    volumeLevel,
  } = req.body;

  // ── Sanitize MAC + debug log (เหมือนกับ uploadAudio) ───────────────────
  const rawMac = req.body.espDeviceId;
  const mac    = normalizeMac(rawMac);
  console.log(`🔍 [snore-logs] MAC raw: '${rawMac}' (length: ${rawMac?.length ?? 0}) → normalized: '${mac}'`);

  // URL ของไฟล์เสียง (ถ้า ESP32 แนบมาด้วย)
  const audioFileUrl = req.file ? `/audios/${req.file.filename}` : null;

  try {
    const user = await findUserByMac(mac);
    if (!user) {
      console.log(`❌ [snore-logs] ไม่พบ user ที่ผูก MAC '${mac}'`);
      return res.status(404).json({ error: 'อุปกรณ์ ESP32 นี้ไม่ได้ลงทะเบียนในระบบ' });
    }

    const log = await prisma.snoreLog.create({
      data: {
        userId:          user.id,
        sessionId:       sessionId ? Number(sessionId) : null,
        recordedAt:      new Date(recordedAt),
        durationSeconds: Number(durationSeconds),
        riskLevel,
        confidenceScore: confidenceScore ? Number(confidenceScore) : null,
        aiAnalysis:      aiAnalysis ?? null,
        audioFileUrl,
        volumeLevel:     volumeLevel != null ? Number(volumeLevel) : null,
      },
    });

    // ส่ง event แบบ real-time ไปยัง room ของเจ้าของอุปกรณ์
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${user.id}`).emit('newSnoreEvent', {
        id:              log.id,
        recordedAt:      log.recordedAt,
        durationSeconds: log.durationSeconds,
        riskLevel:       log.riskLevel,
        confidenceScore: log.confidenceScore,
        aiAnalysis:      log.aiAnalysis,
        volumeLevel:     log.volumeLevel,
        audioFileUrl:    log.audioFileUrl,
      });
    }

    res.status(201).json(log);

  } catch (err) {
    console.error('❌ [audioController.saveSnoreLog]', err.message);
    if (audioFileUrl) cleanupFile(path.join(AUDIO_DIR, req.file.filename));
    res.status(500).json({ error: 'ไม่สามารถบันทึกข้อมูลการแจ้งเตือนได้ กรุณาลองใหม่อีกครั้ง' });
  }
};
