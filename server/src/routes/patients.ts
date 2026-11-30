import { Router } from 'express';
import { query } from '../db.js';

export const patientsRouter = Router();

const COLUMNS = `id, name, to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth, phone, email, insured, created_at`;

patientsRouter.get('/', async (req, res) => {
  const search = String(req.query.search || '').trim();
  const params: unknown[] = [req.user.clinicId];
  let where = `clinic_id = $1`;
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (name ILIKE $2 OR email ILIKE $2 OR phone ILIKE $2)`;
  }
  res.json(await query(`SELECT ${COLUMNS} FROM patients WHERE ${where} ORDER BY name`, params));
});

patientsRouter.get('/:id', async (req, res) => {
  const [patient] = await query(`SELECT ${COLUMNS} FROM patients WHERE id = $1 AND clinic_id = $2`, [
    req.params.id,
    req.user.clinicId,
  ]);
  if (!patient) return res.status(404).json({ error: 'Patient not found.' });
  res.json(patient);
});

patientsRouter.post('/', async (req, res) => {
  const { name, dateOfBirth, phone, email, insured } = req.body || {};
  if (!name || !dateOfBirth) return res.status(400).json({ error: 'Name and date of birth are required.' });
  const [patient] = await query(
    `INSERT INTO patients (clinic_id, name, date_of_birth, phone, email, insured) VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
    [req.user.clinicId, name, dateOfBirth, phone || null, email || null, !!insured],
  );
  res.status(201).json(patient);
});

patientsRouter.put('/:id', async (req, res) => {
  const { name, dateOfBirth, phone, email, insured } = req.body || {};
  const [patient] = await query(
    `UPDATE patients SET name = COALESCE($3, name), date_of_birth = COALESCE($4, date_of_birth),
       phone = COALESCE($5, phone), email = COALESCE($6, email), insured = COALESCE($7, insured)
     WHERE id = $1 AND clinic_id = $2 RETURNING ${COLUMNS}`,
    [req.params.id, req.user.clinicId, name, dateOfBirth, phone, email, insured],
  );
  if (!patient) return res.status(404).json({ error: 'Patient not found.' });
  res.json(patient);
});
