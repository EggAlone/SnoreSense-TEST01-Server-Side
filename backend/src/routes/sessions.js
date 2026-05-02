/**
 * Sleep Session Routes
 * POST /api/sessions/start  — ESP32 signals sleep start
 * PUT  /api/sessions/:id/end — ESP32 or app signals sleep end
 * GET  /api/sessions         — User's session history (paginated)
 * GET  /api/sessions/:id     — Single session with all logs
 */

import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

const RISK_ORDER = { NORMAL: 0, WARNING: 1, HIGH_RISK: 2 };

// POST /api/sessions/start
router.post('/start', async (req, res) => {
  const { deviceId, startTime } = req.body;
  const user = await prisma.user.findUnique({ where: { deviceId } });
  if (!user) return res.status(404).json({ error: 'Device not registered' });

  const session = await prisma.sleepSession.create({
    data: { userId: user.id, startTime: new Date(startTime) },
  });
  res.status(201).json(session);
});

// PUT /api/sessions/:id/end
router.put('/:id/end', authenticate, async (req, res) => {
  const session = await prisma.sleepSession.findUnique({
    where: { id: Number(req.params.id) },
    include: { snoreLogs: true },
  });
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.userId !== req.user.id) return res.status(403).json({ error: 'Access denied' });

  const endTime = new Date(req.body.endTime || Date.now());
  const totalMinutes = Math.round((endTime - session.startTime) / 60000);
  const totalSnoreMin = Math.round(
    session.snoreLogs.reduce((s, l) => s + l.durationSeconds, 0) / 60
  );
  const overallRisk = session.snoreLogs.reduce(
    (max, l) => (RISK_ORDER[l.riskLevel] > RISK_ORDER[max] ? l.riskLevel : max),
    'NORMAL'
  );

  const updated = await prisma.sleepSession.update({
    where: { id: session.id },
    data: { endTime, totalMinutes, totalSnoreMin, overallRisk },
  });
  res.json(updated);
});

// GET /api/sessions
router.get('/', authenticate, async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Number(req.query.limit) || 10);

  const [sessions, total] = await Promise.all([
    prisma.sleepSession.findMany({
      where: { userId: req.user.id },
      orderBy: { startTime: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.sleepSession.count({ where: { userId: req.user.id } }),
  ]);
  res.json({ sessions, total, page, limit });
});

// GET /api/sessions/:id
router.get('/:id', authenticate, async (req, res) => {
  const session = await prisma.sleepSession.findUnique({
    where: { id: Number(req.params.id) },
    include: { snoreLogs: { orderBy: { recordedAt: 'asc' } } },
  });
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.userId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
  res.json(session);
});

export default router;
