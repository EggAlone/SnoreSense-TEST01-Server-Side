/**
 * Snore Log Routes
 *
 * Hardware path  — POST /api/snore-logs          (deviceId in body, no JWT)
 *   ESP32 sends a short .wav clip via HTTP POST after VAD detects a snore.
 *   The server saves the record to the DB, then emits a Socket.io event
 *   to the owner's browser so the real-time chart updates instantly.
 *
 * Frontend paths — GET /api/snore-logs/tonight
 *                  GET /api/snore-logs/weekly
 *                  GET /api/snore-logs
 *                  GET /api/snore-logs/:id
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// ── Multer — store .wav files sent by the ESP32 ───────────────────────────────
const uploadDir = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const ok = ['.wav', '.mp3', '.ogg'].includes(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('Only audio files are accepted'), ok);
  },
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max per clip
});

// ── Helpers ───────────────────────────────────────────────────────────────────
const RISK_ORDER = { NORMAL: 0, WARNING: 1, HIGH_RISK: 2 };
const highestRisk = (logs) =>
  logs.reduce((max, l) => (RISK_ORDER[l.riskLevel] > RISK_ORDER[max] ? l.riskLevel : max), 'NORMAL');

// ── POST /api/snore-logs ──────────────────────────────────────────────────────
// Called by the ESP32 + AI inference server.
// Accepts optional multipart .wav upload OR plain JSON.
// After saving, emits a Socket.io event to the owner's browser.
router.post('/', upload.single('audio'), async (req, res) => {
  const {
    deviceId,
    recordedAt,
    durationSeconds,
    riskLevel,
    confidenceScore,
    aiAnalysis,
    sessionId,
  } = req.body;

  const user = await prisma.user.findUnique({ where: { deviceId } });
  if (!user) return res.status(404).json({ error: 'Device ID not registered to any user' });

  const audioFileUrl = req.file ? `${uploadDir}/${req.file.filename}` : null;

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
    },
  });

  // ── Real-time push: emit event to the owner's Socket.io room ─────────────
  // This is NOT continuous audio streaming — it is a single JSON event
  // emitted once per snore episode, after AI analysis is complete.
  const io = req.app.get('io');
  if (io) {
    io.to(`user:${user.id}`).emit('newSnoreEvent', {
      id:              log.id,
      recordedAt:      log.recordedAt,
      durationSeconds: log.durationSeconds,
      riskLevel:       log.riskLevel,
      confidenceScore: log.confidenceScore,
      aiAnalysis:      log.aiAnalysis,
    });
  }

  res.status(201).json(log);
});

// ── GET /api/snore-logs/tonight ───────────────────────────────────────────────
router.get('/tonight', authenticate, async (req, res) => {
  const windowStart = new Date();
  windowStart.setHours(20, 0, 0, 0);
  const windowEnd = new Date(windowStart);
  windowEnd.setDate(windowEnd.getDate() + 1);
  windowEnd.setHours(12, 0, 0, 0);

  const logs = await prisma.snoreLog.findMany({
    where: { userId: req.user.id, recordedAt: { gte: windowStart, lte: windowEnd } },
    orderBy: { recordedAt: 'asc' },
  });

  const totalSnoreSeconds = logs.reduce((s, l) => s + l.durationSeconds, 0);
  res.json({
    logs,
    totalSnoreSeconds,
    totalSnoreMinutes: Math.round(totalSnoreSeconds / 60),
    highestRisk: highestRisk(logs),
    eventCount: logs.length,
  });
});

// ── GET /api/snore-logs/weekly ────────────────────────────────────────────────
router.get('/weekly', authenticate, async (req, res) => {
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
        date: d.toISOString().split('T')[0],
        day:  d.toLocaleDateString('en-US', { weekday: 'short' }),
        totalSnoreMinutes: Math.round(logs.reduce((s, l) => s + l.durationSeconds, 0) / 60),
        riskLevel: highestRisk(logs),
        eventCount: logs.length,
      };
    })
  );
  res.json(days);
});

// ── GET /api/snore-logs ───────────────────────────────────────────────────────
router.get('/', authenticate, async (req, res) => {
  const page  = Math.max(1, Number(req.query.page)  || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);

  const [logs, total] = await Promise.all([
    prisma.snoreLog.findMany({
      where: { userId: req.user.id },
      orderBy: { recordedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.snoreLog.count({ where: { userId: req.user.id } }),
  ]);
  res.json({ logs, total, page, limit, pages: Math.ceil(total / limit) });
});

// ── GET /api/snore-logs/:id ───────────────────────────────────────────────────
router.get('/:id', authenticate, async (req, res) => {
  const log = await prisma.snoreLog.findUnique({ where: { id: Number(req.params.id) } });
  if (!log)                      return res.status(404).json({ error: 'Log not found' });
  if (log.userId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
  res.json(log);
});

export default router;
