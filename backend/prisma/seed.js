/**
 * Run:  node prisma/seed.js
 * Creates Ahmed's account and 7 nights of snore data.
 */

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // ── Delete existing data cleanly ──────────────────────────────────────────
  await prisma.snoreLog.deleteMany();
  await prisma.sleepSession.deleteMany();
  await prisma.authToken.deleteMany();
  await prisma.user.deleteMany();

  // ── Ahmed's account ───────────────────────────────────────────────────────
  const ahmed = await prisma.user.create({
    data: {
      email:        'ahmed@snoresense.com',
      name:         'Ahmed Rasyid',
      passwordHash: await bcrypt.hash('ahmed123', 12),
      deviceId:     'ESP32-DEVICE-001',
    },
  });
  console.log(`✅ User created: ${ahmed.name} (${ahmed.email})`);

  // ── 7 nights of sleep data ────────────────────────────────────────────────
  const NIGHTS = [
    { daysAgo: 6, snoreMin: 18, risk: 'NORMAL',    ai: 'พบการกรนน้อยมาก รูปแบบการนอนหลับอยู่ในเกณฑ์ปกติ'                                                                                   },
    { daysAgo: 5, snoreMin: 42, risk: 'WARNING',   ai: 'การกรนระดับปานกลาง ตรวจพบความถี่เพิ่มขึ้นในช่วงเวลา 00:00–02:00 น.'                                                               },
    { daysAgo: 4, snoreMin: 75, risk: 'HIGH_RISK', ai: 'ตรวจพบการกรนรุนแรงร่วมกับการหยุดหายใจไม่สม่ำเสมอ อาจเป็นสัญญาณของภาวะหยุดหายใจขณะหลับ กรุณาพบแพทย์'                            },
    { daysAgo: 3, snoreMin: 31, risk: 'WARNING',   ai: 'การกรนระดับเล็กน้อยถึงปานกลาง ไม่พบรูปแบบการหยุดหายใจขณะหลับในคืนนี้'                                                            },
    { daysAgo: 2, snoreMin: 10, risk: 'NORMAL',    ai: 'พบการกรนน้อยมาก รูปแบบการนอนหลับอยู่ในเกณฑ์ดี คุณภาพการนอนหลับดีเยี่ยม'                                                         },
    { daysAgo: 1, snoreMin: 55, risk: 'WARNING',   ai: 'ระยะเวลาการกรนสูงกว่าค่าเฉลี่ย ตรวจพบความถี่การกรนเพิ่มขึ้นในช่วงหลับลึก ควรสังเกตอาการต่อเนื่อง'                              },
    { daysAgo: 0, snoreMin: 45, risk: 'WARNING',   ai: 'ตรวจพบการกรนระดับปานกลาง เหตุการณ์กรนส่วนใหญ่เกิดในช่วงเวลา 01:00–03:00 น. แนะนำให้ลองนอนตะแคง' },
  ];

  for (const { daysAgo, snoreMin, risk, ai } of NIGHTS) {
    const start = new Date();
    start.setDate(start.getDate() - daysAgo);
    start.setHours(22, 45, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    end.setHours(6, 15, 0, 0);

    const session = await prisma.sleepSession.create({
      data: {
        userId:       ahmed.id,
        startTime:    start,
        endTime:      end,
        totalMinutes: 450,
        totalSnoreMin: snoreMin,
        overallRisk:  risk,
      },
    });

    const eventCount = Math.max(3, Math.round(snoreMin / 8));
    for (let i = 0; i < eventCount; i++) {
      const offset = Math.floor(Math.random() * 7 * 60 * 60 * 1000);
      await prisma.snoreLog.create({
        data: {
          userId:          ahmed.id,
          sessionId:       session.id,
          recordedAt:      new Date(start.getTime() + offset),
          durationSeconds: Math.round((snoreMin * 60) / eventCount),
          riskLevel:       risk,
          confidenceScore: 0.85 + Math.random() * 0.14,
          aiAnalysis:      ai,
        },
      });
    }

    console.log(`  📅 ${start.toDateString()} — ${snoreMin} นาที · ${risk}`);
  }

  console.log('\n🎉 Seed complete.');
  console.log('   Login → ahmed@snoresense.com / ahmed123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
