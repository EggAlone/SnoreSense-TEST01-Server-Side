/**
 * ════════════════════════════════════════════════════════════════════
 *  server.js — Entry Point ของ SnoreSense Backend
 * ════════════════════════════════════════════════════════════════════
 *
 * SnoreSense: ระบบแจ้งเตือนการนอนหลับที่อาจนำไปสู่ความเสี่ยงต่างๆ
 * ─────────────────────────────────────────────────────────────────
 * ไฟล์นี้เป็น "จุดเริ่มต้น" ของแอปทั้งหมด หน้าที่หลักคือ:
 *   1. โหลด Middleware (CORS, JSON parser, Static files)
 *   2. เชื่อม Socket.io กับ HTTP Server
 *   3. ลงทะเบียน API Routes
 *   4. เปิดรับการเชื่อมต่อ (Listen)
 *   5. จัดการ Graceful Shutdown อย่างปลอดภัย
 *
 * หลักการออกแบบ:
 * ─────────────────────────────────────────────────────────────────
 * ไฟล์นี้ไม่มี Business Logic — Logic อยู่ใน controllers/ และ routes/
 * server.js เป็นแค่ "ตัวประกอบ" (Composition Root)
 * ════════════════════════════════════════════════════════════════════
 */

import 'dotenv/config'; // โหลด .env ก่อนทุกอย่าง (ต้อง import บรรทัดแรกเสมอ)
import { createServer }   from 'http';
import express            from 'express';
import cors               from 'cors';
import os                 from 'os';
import { fileURLToPath }  from 'url';
import { dirname, join }  from 'path';

import { prisma }              from './config/database.js';
import { setupSocket }         from './config/socket.js';
import apiRoutes               from './routes/apiRoutes.js';
import { startMqttSubscriber } from './services/mqttSubscriber.js';

// ── Setup ────────────────────────────────────────────────────────────────────
const app        = express();
const httpServer = createServer(app); // ห่อ Express ด้วย http.Server เพื่อให้ Socket.io ใช้ได้
const PORT       = process.env.PORT || 3001;
const __dirname  = dirname(fileURLToPath(import.meta.url));

// ── Socket.io ────────────────────────────────────────────────────────────────
// ต้อง setup ก่อน middleware อื่นๆ เพราะต้องการ httpServer ก่อนที่จะ listen
const io = setupSocket(app, httpServer);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  // origin: true = ยอมรับทุก Origin (เหมาะสำหรับ Local Network: ESP32, โทรศัพท์, dev)
  origin:      true,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' })); // parse JSON body สูงสุด 10MB

// ── Static Files: ให้บริการไฟล์เสียงผ่าน /audios/filename.wav ──────────────
// เปลี่ยนจาก ../public/audios → ../storage/audios เพื่อแยก runtime data
// ออกจาก static assets ที่ deploy ไปกับโค้ด
app.use('/audios', express.static(join(__dirname, '../storage/audios')));

// ── Health Check ─────────────────────────────────────────────────────────────
// ใช้ตรวจสอบว่า server ทำงานอยู่ (สำหรับ Docker, Load Balancer, Uptime Monitors)
app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', ts: new Date().toISOString() })
);

// ── API Routes ────────────────────────────────────────────────────────────────
// Mount ทุก route ภายใต้ /api prefix
// ตัวอย่าง: GET /api/snore-logs/tonight → routes/apiRoutes.js
app.use('/api', apiRoutes);

// ── Global Error Handler ──────────────────────────────────────────────────────
// Express จะส่ง error มาที่นี่เมื่อ middleware เรียก next(err)
// ต้องมีพารามิเตอร์ครบ 4 ตัว (err, req, res, next) Express จึงรู้ว่าเป็น error handler
app.use((err, _req, res, _next) => {
  console.error('❌ [GlobalError]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
});

// ── Graceful Shutdown ─────────────────────────────────────────────────────────
// ทำไมต้อง Graceful Shutdown?
// ถ้าหยุด server กะทันหัน request ที่กำลังประมวลผลอยู่จะถูกตัดขาด
// Graceful shutdown รอให้ request ปัจจุบันเสร็จก่อน แล้วค่อยปิด
async function shutdown(signal) {
  console.log(`\n⚠️  [${signal}] กำลังปิดเซิร์ฟเวอร์อย่างปลอดภัย...`);
  httpServer.close(async () => {
    await prisma.$disconnect(); // ปิด connection pool กับฐานข้อมูล
    console.log('✅ ปิดการเชื่อมต่อทั้งหมดเรียบร้อยแล้ว');
    process.exit(0);
  });
}

// SIGINT  = Ctrl+C ใน Terminal
// SIGTERM = Docker / systemd stop command
// SIGUSR2 = Nodemon restart (ป้องกัน EADDRINUSE)
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGUSR2', () => shutdown('SIGUSR2'));

// ── LAN IPv4 detection ────────────────────────────────────────────────────────
// ใช้แสดง URL ที่ ESP32 / โทรศัพท์ในวง Wi-Fi เดียวกันใช้เรียกได้จริง
// 0.0.0.0 ตอน listen หมายถึง "ฟังทุก interface" — ESP32 จะเข้าถึงได้
function getLanIPv4s() {
  const ifaces = os.networkInterfaces();
  const result = [];
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        result.push({ name, address: info.address });
      }
    }
  }
  return result;
}

// ── Start Server ──────────────────────────────────────────────────────────────
// bind '0.0.0.0' ระบุชัดเจนว่ารับการเชื่อมต่อจากทุก network interface (รวม LAN)
// หาก bind 'localhost' หรือ '127.0.0.1' ESP32 จะเชื่อมต่อไม่ได้ (Connection Refused)
const server = httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`\n✅ SnoreSense Backend พร้อมใช้งานบนพอร์ต ${PORT}`);
  console.log(`   • Local      →  http://localhost:${PORT}`);
  for (const { name, address } of getLanIPv4s()) {
    console.log(`   • LAN (${name})  →  http://${address}:${PORT}`);
  }
  console.log(`   • Socket.io  →  ws://<ip>:${PORT}`);
  console.log(`\n📡 ตั้ง SERVER_IP ใน firmware ESP32 ให้ตรงกับ LAN IP ด้านบน`);
  console.log(`   (ESP32 ต้องอยู่ Wi-Fi 2.4 GHz เดียวกับเครื่องนี้)\n`);

  // ── เริ่ม MQTT subscriber (background) ─────────────────────────────────
  // เปิดหลัง httpServer.listen เพื่อให้ Socket.io พร้อมรับ event emit
  // หาก broker ยังไม่ขึ้น mqtt client จะ retry เองทุก 5 วินาที (ไม่ crash)
  startMqttSubscriber(io);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ พอร์ต ${PORT} กำลังถูกใช้งานอยู่ โปรดรอสักครู่หรือใช้คำสั่ง npx kill-port ${PORT}`);
    process.exit(1);
  } else {
    console.error(`❌ เกิดข้อผิดพลาดของเซิร์ฟเวอร์: ${err.message}`);
    process.exit(1);
  }
});
