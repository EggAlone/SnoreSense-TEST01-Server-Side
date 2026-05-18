/**
 * ════════════════════════════════════════════════════════════════════
 *  prisma/seed.js — Wipe-only utility (Production-ready)
 * ════════════════════════════════════════════════════════════════════
 *
 * Run: node prisma/seed.js
 *
 * จุดประสงค์:
 * ─────────────────────────────────────────────────────────────────
 * ล้างข้อมูลทั้งหมดในฐานข้อมูลเพื่อเริ่มต้นจาก state ว่าง
 * เหมาะสำหรับ deploy production ครั้งแรก หรือ reset ระบบทดสอบ
 *
 * ⚠️ คำเตือน:
 * ─────────────────────────────────────────────────────────────────
 * คำสั่งนี้ลบข้อมูลทั้งหมดอย่างถาวร — ห้ามรันใน production ที่มีข้อมูลจริง
 * ผู้ใช้ที่ต้องการเข้าใช้งานต้องสมัครสมาชิกผ่านหน้า /register เท่านั้น
 * ไม่มีบัญชีทดสอบให้ใช้
 * ════════════════════════════════════════════════════════════════════
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // ── ลบข้อมูลตามลำดับ foreign key (child → parent) ────────────────────────
  await prisma.snoreLog.deleteMany();
  await prisma.sleepSession.deleteMany();
  await prisma.authToken.deleteMany();
  await prisma.user.deleteMany();

  console.log('✅ ล้างข้อมูลทั้งหมดในฐานข้อมูลเรียบร้อยแล้ว');
  console.log('   → ระบบพร้อมรับการลงทะเบียนผู้ใช้ใหม่ผ่านหน้า /register');
}

main()
  .catch((e) => { console.error('❌ ไม่สามารถล้างข้อมูลได้:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
