/**
 * ════════════════════════════════════════════════════════════════════
 *  services/mqttSubscriber.js — MQTT → Disk → Prisma → Socket.io
 * ════════════════════════════════════════════════════════════════════
 *
 *  Subscriber ตัวเดียวรับ 3 topic จากอุปกรณ์ ESP32:
 *
 *    1) snoresense/audio/upload
 *         payload audio (base64 WAV) → บันทึก SnoreLog + emit dashboard
 *
 *    2) snoresense/discovery
 *         ESP32 ประกาศตัวเองตอนต่อ MQTT สำเร็จ
 *         → upsert PendingDevice (ถ้า MAC ยังไม่ถูก claim โดย user)
 *
 *    3) snoresense/status
 *         online/offline (LWT) จาก ESP32
 *         → update PendingDevice.online และ broadcast Socket.IO เมื่อ user
 *           เป็นเจ้าของอุปกรณ์
 *
 *  รูปแบบ payload ของแต่ละ topic ดูใน firmware/main/main.ino (v4.0)
 *
 *  หลักการออกแบบ:
 *  ─────────────────────────────────────────────────────────────────
 *  - dispatch ตาม topic name ในที่เดียว แล้วเรียก handler แยกตามชนิด
 *  - exception ใน handler หนึ่งไม่ฆ่า subscriber ทั้งตัว
 *  - retain message: discovery/status ใช้ retained ทำให้ subscriber ที่ขึ้นมา
 *    หลัง ESP32 ก็เห็นสถานะล่าสุด (idempotent — upsert ซ้ำได้)
 * ════════════════════════════════════════════════════════════════════
 */

import mqtt           from 'mqtt';
import fs             from 'fs';
import path           from 'path';
import crypto         from 'crypto';
import { prisma }     from '../config/database.js';
import {
  AUDIO_DIR,
  normalizeMac,
  findUserByMac,
  riskFromVolume,
} from '../controllers/audioController.js';

// ── ค่าคงที่/Config ที่ดึงจาก env ─────────────────────────────────────
const BROKER_URL =
  process.env.MQTT_BROKER_URL || 'wss://cpe.local/mqtt';

// รองรับ env เดิม MQTT_TOPIC เพื่อ backward-compat (ใช้เป็น audio topic)
const TOPICS = {
  audio:     process.env.MQTT_TOPIC_AUDIO     || process.env.MQTT_TOPIC || 'snoresense/audio/upload',
  discovery: process.env.MQTT_TOPIC_DISCOVERY || 'snoresense/discovery',
  status:    process.env.MQTT_TOPIC_STATUS    || 'snoresense/status',
};

const REJECT_UNAUTHORIZED =
  process.env.MQTT_REJECT_UNAUTHORIZED !== 'false';

// QoS 1 = at-least-once delivery — ต้องการความมั่นใจว่า message ถึง
const SUBSCRIBE_QOS = 1;

/**
 * ประมาณความยาวเสียงจากขนาดไฟล์ WAV (เผื่อ payload ไม่ส่ง durationSeconds)
 * สูตรอิงสเปก ESP32 firmware v4: 16 kHz × 16-bit mono = 32000 byte/sec
 */
const estimateDurationFromBytes = (bytes) =>
  Math.max(1, Math.round(bytes / 32000));

// ════════════════════════════════════════════════════════════════════
//  Handler 1: audio upload (snoresense/audio/upload)
// ════════════════════════════════════════════════════════════════════

function validateAudioPayload(p) {
  if (!p || typeof p !== 'object') return { ok: false, reason: 'payload ไม่ใช่ JSON object' };
  if (!p.espDeviceId)              return { ok: false, reason: 'ขาด espDeviceId' };
  if (!p.audioBase64)              return { ok: false, reason: 'ขาด audioBase64' };
  return { ok: true };
}

async function saveAudioToDisk(audioBuffer) {
  if (!fs.existsSync(AUDIO_DIR)) {
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
  }
  const suffix   = crypto.randomBytes(4).toString('hex');
  const filename = `${Date.now()}-${suffix}-snore.wav`;
  const fullPath = path.join(AUDIO_DIR, filename);
  await fs.promises.writeFile(fullPath, audioBuffer);
  return { filename, fullPath, audioFileUrl: `/audios/${filename}` };
}

async function handleAudio(io, payload) {
  const v = validateAudioPayload(payload);
  if (!v.ok) {
    console.warn(`⚠️  [MQTT audio] payload ไม่ผ่านการตรวจ: ${v.reason}`);
    return;
  }

  const mac  = normalizeMac(payload.espDeviceId);
  const user = await findUserByMac(mac);
  if (!user) {
    console.warn(`⚠️  [MQTT audio] ไม่พบ user ผูก MAC '${mac}' — drop (อาจยังไม่ได้ claim)`);
    return;
  }

  const audioBuffer = Buffer.from(payload.audioBase64, 'base64');
  if (audioBuffer.length < 44) {
    console.warn(`⚠️  [MQTT audio] buffer สั้นเกินไป (${audioBuffer.length} byte) — drop`);
    return;
  }

  const { audioFileUrl } = await saveAudioToDisk(audioBuffer);

  const volFloat = payload.volumeLevel != null ? Number(payload.volumeLevel) : null;
  const durSec   = payload.durationSeconds != null
    ? Number(payload.durationSeconds)
    : estimateDurationFromBytes(audioBuffer.length);
  const recordedAt = payload.recordedAt ? new Date(payload.recordedAt) : new Date();

  const log = await prisma.snoreLog.create({
    data: {
      userId:          user.id,
      recordedAt,
      durationSeconds: durSec,
      riskLevel:       riskFromVolume(volFloat),
      volumeLevel:     volFloat,
      audioFileUrl,
      confidenceScore: null,
      aiAnalysis:      null,
      sessionId:       null,
    },
  });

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

  console.log(
    `✅ [MQTT audio] บันทึก SnoreLog id=${log.id}  user=${user.id}  ` +
    `bytes=${audioBuffer.length}  vol=${volFloat}  risk=${log.riskLevel}`
  );
}

// ════════════════════════════════════════════════════════════════════
//  Handler 2: discovery (snoresense/discovery)
//  ESP32 ส่ง JSON: { mac, ip_ap, ip_sta, ap_ssid, firmware, sample_rate, ... }
// ════════════════════════════════════════════════════════════════════

async function handleDiscovery(io, payload) {
  if (!payload?.mac) {
    console.warn('⚠️  [MQTT discovery] payload ขาด mac');
    return;
  }
  const mac = normalizeMac(payload.mac);

  // ถ้า MAC นี้ถูก claim โดย user แล้ว ไม่ต้องสร้าง PendingDevice
  const existingUser = await findUserByMac(mac);
  if (existingUser) {
    console.log(`ℹ️  [MQTT discovery] MAC '${mac}' ถูก claim โดย user ${existingUser.id} แล้ว — ข้าม`);
    return;
  }

  const now = new Date();
  await prisma.pendingDevice.upsert({
    where: { mac },
    create: {
      mac,
      ipAp:       payload.ip_ap     || null,
      ipSta:      payload.ip_sta    || null,
      apSsid:     payload.ap_ssid   || null,
      firmware:   payload.firmware  || null,
      sampleRate: payload.sample_rate != null ? Number(payload.sample_rate) : null,
      bitDepth:   payload.bit_depth   != null ? Number(payload.bit_depth)   : null,
      chunkMs:    payload.chunk_ms    != null ? Number(payload.chunk_ms)    : null,
      online:     true,
      lastSeenAt: now,
    },
    update: {
      ipAp:       payload.ip_ap     ?? undefined,
      ipSta:      payload.ip_sta    ?? undefined,
      apSsid:     payload.ap_ssid   ?? undefined,
      firmware:   payload.firmware  ?? undefined,
      online:     true,
      lastSeenAt: now,
    },
  });

  console.log(`✅ [MQTT discovery] upsert PendingDevice mac=${mac}  fw=${payload.firmware || '?'}`);

  // ป้ายให้ทุก client ที่ดูหน้า "อุปกรณ์ที่พบ" รีโหลด (broadcast ทั่วทั้ง namespace)
  if (io) {
    io.emit('pendingDeviceUpdated', { mac, online: true });
  }
}

// ════════════════════════════════════════════════════════════════════
//  Handler 3: status (snoresense/status)
//  payload: { mac, status: 'online' | 'offline', ip_ap? }
// ════════════════════════════════════════════════════════════════════

async function handleStatus(io, payload) {
  if (!payload?.mac || !payload?.status) {
    console.warn('⚠️  [MQTT status] payload ขาด mac หรือ status');
    return;
  }

  const mac    = normalizeMac(payload.mac);
  const online = payload.status === 'online';
  const now    = new Date();

  // อัปเดต PendingDevice ถ้ามี
  const pending = await prisma.pendingDevice.findUnique({ where: { mac } });
  if (pending) {
    await prisma.pendingDevice.update({
      where: { mac },
      data:  { online, lastSeenAt: now },
    });
  }

  // ถ้า MAC ถูก claim แล้ว แจ้ง user ผ่าน Socket.io ว่าอุปกรณ์ online/offline
  const user = await findUserByMac(mac);
  if (user && io) {
    io.to(`user:${user.id}`).emit('deviceStatus', { mac, online });
  }

  // broadcast ให้หน้ารายการอุปกรณ์ที่พบ
  if (io) {
    io.emit('pendingDeviceUpdated', { mac, online });
  }

  console.log(`✅ [MQTT status] mac=${mac}  status=${payload.status}`);
}

// ════════════════════════════════════════════════════════════════════
//  Dispatcher: topic → handler
// ════════════════════════════════════════════════════════════════════

async function handleMessage(io, topic, rawPayload) {
  let payload;
  try {
    payload = JSON.parse(rawPayload.toString('utf8'));
  } catch (e) {
    console.warn(`⚠️  [MQTT] parse JSON ล้มเหลว (topic=${topic}): ${e.message}`);
    return;
  }

  switch (topic) {
    case TOPICS.audio:     await handleAudio(io, payload);     break;
    case TOPICS.discovery: await handleDiscovery(io, payload); break;
    case TOPICS.status:    await handleStatus(io, payload);    break;
    default:
      console.warn(`⚠️  [MQTT] รับ message จาก topic ที่ไม่ได้ register: ${topic}`);
  }
}

// ════════════════════════════════════════════════════════════════════
//  Entry point — เรียกครั้งเดียวจาก server.js
// ════════════════════════════════════════════════════════════════════

export function startMqttSubscriber(io) {
  if (!BROKER_URL) {
    console.log('ℹ️  [MQTT] ไม่ได้ตั้ง MQTT_BROKER_URL — ข้ามการเปิด subscriber');
    return null;
  }

  console.log(`📡 [MQTT] กำลังเชื่อม broker: ${BROKER_URL}`);
  console.log(`   audio     : ${TOPICS.audio}`);
  console.log(`   discovery : ${TOPICS.discovery}`);
  console.log(`   status    : ${TOPICS.status}`);
  if (!REJECT_UNAUTHORIZED) {
    console.log('   ⚠️  TLS verify ปิดอยู่ (self-signed cert ใน dev)');
  }

  const client = mqtt.connect(BROKER_URL, {
    clientId: `snoresense-server-${crypto.randomBytes(4).toString('hex')}`,
    clean:              true,
    reconnectPeriod:    5000,
    connectTimeout:     10_000,
    rejectUnauthorized: REJECT_UNAUTHORIZED,
  });

  client.on('connect', () => {
    console.log('✅ [MQTT] connect สำเร็จ');
    const topicList = [TOPICS.audio, TOPICS.discovery, TOPICS.status];
    client.subscribe(topicList, { qos: SUBSCRIBE_QOS }, (err, granted) => {
      if (err) {
        console.error(`❌ [MQTT] subscribe ล้มเหลว: ${err.message}`);
      } else {
        for (const g of granted) {
          console.log(`✅ [MQTT] subscribed: ${g.topic}  (QoS ${g.qos})`);
        }
      }
    });
  });

  client.on('reconnect', () => console.log('🔄 [MQTT] กำลัง reconnect...'));
  client.on('close',     () => console.log('⚠️  [MQTT] connection ปิด'));
  client.on('error',     (err) => console.error(`❌ [MQTT] error: ${err.message}`));

  client.on('message', async (topic, payload) => {
    try {
      await handleMessage(io, topic, payload);
    } catch (e) {
      console.error(`❌ [MQTT] handleMessage error (topic=${topic}): ${e.message}`);
    }
  });

  return client;
}
