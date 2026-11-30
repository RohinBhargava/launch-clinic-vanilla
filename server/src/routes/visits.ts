import { Router } from 'express';
import { summarizeNote } from '../ai.js';
import { query } from '../db.js';
import { estimate } from '../pricing.js';
import { getReminderVisit, sendReminder } from '../reminders.js';

export const visitsRouter = Router();

const VISIT_TYPES = ['new-patient', 'follow-up', 'telehealth', 'procedure'];

const VISIT_COLUMNS = `v.id, v.patient_id, COALESCE(p.name, v.patient_name) AS patient_name, v.scheduled_at, v.visit_type, v.duration_minutes, v.reason, v.status, v.note, v.reminder_sent_at, v.estimate_cents, v.summary, COALESCE(p.insured, false) AS patient_insured`;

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

export async function getVisit(id: string, clinicId: string) {
  const [visit] = await query(
    `SELECT ${VISIT_COLUMNS} FROM visits v LEFT JOIN patients p ON p.id = v.patient_id WHERE v.id = $1 AND v.clinic_id = $2`,
    [id, clinicId],
  );
  return visit;
}

visitsRouter.post('/', async (req, res) => {
  const { patientId, scheduledAt, visitType = 'follow-up', durationMinutes = 30, reason = '' } = req.body || {};
  if (!patientId || !scheduledAt) return res.status(400).json({ error: 'Patient and time are required.' });
  if (!VISIT_TYPES.includes(visitType)) return res.status(400).json({ error: 'Unknown visit type.' });
  const [patient] = await query(`SELECT id FROM patients WHERE id = $1 AND clinic_id = $2`, [patientId, req.user.clinicId]);
  if (!patient) return res.status(400).json({ error: 'Patient not found.' });
  const [created] = await query(
    `INSERT INTO visits (clinic_id, patient_id, scheduled_at, visit_type, duration_minutes, reason)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [req.user.clinicId, patientId, new Date(scheduledAt), visitType, Number(durationMinutes), reason],
  );
  res.status(201).json(await getVisit(created.id, req.user.clinicId));
});

export async function cancelVisit(id: string, clinicId: string) {
  const [row] = await query(
    `UPDATE visits SET status = 'cancelled' WHERE id = $1 AND clinic_id = $2 AND status = 'scheduled' RETURNING id`,
    [id, clinicId],
  );
  return !!row;
}

visitsRouter.post('/:id/cancel', async (req, res) => {
  const visit = await getVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  if (!(await cancelVisit(visit.id, req.user.clinicId))) {
    return res.status(409).json({ error: `This visit is already ${visit.status}.` });
  }
  res.json(await getVisit(visit.id, req.user.clinicId));
});

visitsRouter.put('/:id/note', async (req, res) => {
  const note = String(req.body?.note ?? '');
  if (note.length > 2000) return res.status(400).json({ error: 'Keep the note under 2000 characters.' });
  const [row] = await query(`UPDATE visits SET note = $3 WHERE id = $1 AND clinic_id = $2 RETURNING id`, [
    req.params.id,
    req.user.clinicId,
    note,
  ]);
  if (!row) return res.status(404).json({ error: 'Visit not found.' });
  res.json(await getVisit(row.id, req.user.clinicId));
});

// Send the reminder for one visit right now.
visitsRouter.post('/:id/remind', async (req, res) => {
  const visit = await getReminderVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  const sent = await sendReminder(visit);
  res.json({ sent, visit: await getVisit(visit.id, req.user.clinicId) });
});

// Price estimate. Uses the patient's insured flag unless the caller says otherwise.
visitsRouter.post('/:id/estimate', async (req, res) => {
  const visit = await getVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  const insured = typeof req.body?.insured === 'boolean' ? req.body.insured : visit.patient_insured;
  const result = estimate(visit.visit_type, visit.duration_minutes, insured);
  await query(`UPDATE visits SET estimate_cents = $2 WHERE id = $1`, [visit.id, result.totalCents]);
  res.json({ visitId: visit.id, ...result });
});

// Plain-language summary of the visit note for the patient.
visitsRouter.post('/:id/summary', async (req, res) => {
  const visit = await getVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  if (!visit.note) return res.status(400).json({ error: 'Add a note to this visit first.' });
  const summary = await summarizeNote(visit.note, visit.patient_name, visit.visit_type);
  await query(`UPDATE visits SET summary = $2 WHERE id = $1`, [visit.id, summary]);
  res.json(await getVisit(visit.id, req.user.clinicId));
});
