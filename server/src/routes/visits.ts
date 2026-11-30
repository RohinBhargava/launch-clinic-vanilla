import { Router } from 'express';
import { query } from '../db.js';

export const visitsRouter = Router();

const VISIT_COLUMNS = `v.id, v.patient_id, COALESCE(p.name, v.patient_name) AS patient_name, v.scheduled_at, v.visit_type, v.duration_minutes, v.reason, v.status`;

function dayBounds() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

// GET /api/visits?range=today|upcoming|all
visitsRouter.get('/', async (req, res) => {
  const range = String(req.query.range || 'all');
  const { start, end } = dayBounds();
  let where = `v.clinic_id = $1`;
  const params: unknown[] = [req.user.clinicId];
  if (range === 'today') {
    where += ` AND v.scheduled_at >= $2 AND v.scheduled_at < $3`;
    params.push(start, end);
  } else if (range === 'upcoming') {
    where += ` AND v.scheduled_at >= $2`;
    params.push(end);
  }
  const rows = await query(`SELECT ${VISIT_COLUMNS} FROM visits v LEFT JOIN patients p ON p.id = v.patient_id WHERE ${where} ORDER BY v.scheduled_at LIMIT 200`, params);
  res.json(rows);
});

visitsRouter.get('/:id', async (req, res) => {
  const [visit] = await query(`SELECT ${VISIT_COLUMNS} FROM visits v LEFT JOIN patients p ON p.id = v.patient_id WHERE v.id = $1 AND v.clinic_id = $2`, [
    req.params.id,
    req.user.clinicId,
  ]);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  res.json(visit);
});
