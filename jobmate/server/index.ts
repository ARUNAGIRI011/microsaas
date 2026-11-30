import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, webhooks } from './routes.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const allowedOrigins = (process.env.APP_ORIGINS || 'http://localhost:5173').split(',').map(value => value.trim()).filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: false,
  allowedHeaders: ['authorization','content-type','x-workspace-id','x-razorpay-signature','x-razorpay-event-id'],
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS']
}));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'jobmate-api', time: new Date().toISOString() }));

// Razorpay signature verification requires the exact raw request bytes.
app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '256kb' }), webhooks);
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }), api);

if (process.env.SERVE_FRONTEND === 'true') {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const dist = path.resolve(currentDir, '../dist');
  app.use(express.static(dist));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) return res.status(400).json({ error: 'validation_error', issues: error.issues });
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'file_too_large', message: 'Resume files must be 15 MB or smaller.' });
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error';
  if (process.env.NODE_ENV !== 'production') console.error(error);
  res.status(500).json({ error: 'internal_server_error', message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : message });
});
app.listen(port, () => console.log('JobMate API listening on port ' + port));
