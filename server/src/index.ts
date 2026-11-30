import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { authRouter, requireAuth } from './auth.js';
import { config } from './config.js';
import { migrate } from './db.js';
import { startReminderTimer } from './reminders.js';
import { assistantRouter } from './routes/assistant.js';
import { codingRouter } from './routes/coding.js';
import { patientsRouter } from './routes/patients.js';
import { shopRouter } from './routes/shop.js';
import { visitsRouter } from './routes/visits.js';
import { seedIfEmpty } from './seed.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/visits', requireAuth, visitsRouter);
app.use('/api/patients', requireAuth, patientsRouter);
app.use('/api/assistant', requireAuth, assistantRouter);
app.use('/api/shop', requireAuth, shopRouter);
app.use('/api/coding', requireAuth, codingRouter);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Something went wrong.' });
});

await migrate();
await seedIfEmpty();
startReminderTimer();
app.listen(config.port, () => console.log(`API listening on http://localhost:${config.port}`));
