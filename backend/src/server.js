import 'dotenv/config';
import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import { setupSocket } from './socket/index.js';
import authRoutes from './routes/auth.js';
import snoreLogRoutes from './routes/snoreLogs.js';
import sessionRoutes from './routes/sessions.js';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3001;

// ── Socket.io (must be set up before routes so io is on app) ─────────────────
setupSocket(app, httpServer);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.use('/api/auth',       authRoutes);
app.use('/api/snore-logs', snoreLogRoutes);
app.use('/api/sessions',   sessionRoutes);

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[ERROR]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

// ── Start ─────────────────────────────────────────────────────────────────────
// Use httpServer (not app.listen) so Socket.io shares the same port
httpServer.listen(PORT, () => {
  console.log(`SnoreSense API  →  http://localhost:${PORT}`);
  console.log(`Socket.io       →  ws://localhost:${PORT}`);
});
