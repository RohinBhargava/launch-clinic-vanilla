import { Router } from 'express';
import { query } from '../db.js';

export const codingRouter = Router();

// Sample procedure codes. These are made up for the demo and are not CPT codes.
export const PROCEDURES: Record<string, { description: string; maxUnits: number }> = {
  'V-NEW': { description: 'Office visit, new patient', maxUnits: 1 },
  'V-EST': { description: 'Office visit, established patient', maxUnits: 1 },
  'V-TELE': { description: 'Telehealth visit', maxUnits: 1 },
  'P-ECG': { description: 'Electrocardiogram', maxUnits: 1 },
  'P-SPIRO': { description: 'Spirometry', maxUnits: 1 },
  'P-A1C': { description: 'Hemoglobin A1c test', maxUnits: 1 },
  'P-UA': { description: 'Urinalysis', maxUnits: 2 },
  'P-VACC': { description: 'Vaccine administration', maxUnits: 4 },
  'P-SPLINT': { description: 'Ankle splint application', maxUnits: 2 },
};

// Sample pairing rules.
// Procedures that cannot be billed on the same claim.
const NOT_TOGETHER: [string, string][] = [
  ['V-NEW', 'V-EST'],
  ['V-TELE', 'V-NEW'],
  ['V-TELE', 'V-EST'],
  ['V-TELE', 'P-ECG'],
  ['V-TELE', 'P-SPLINT'],
];
// Procedures that need one of these diagnoses on the claim.
const NEEDS_DIAGNOSIS: Record<string, string[]> = {
  'P-A1C': ['E11.9'],
  'P-SPIRO': ['J45.909', 'R05.9'],
  'P-ECG': ['I10', 'E78.5'],
  'P-UA': ['N39.0'],
  'P-VACC': ['Z23'],
  'P-SPLINT': ['S93.401A'],
};

type VisitCode = { id: string; code: string; kind: 'diagnosis' | 'procedure'; units: number; description: string | null };

async function findVisit(id: string, clinicId: string) {
  const [visit] = await query(`SELECT id, status, billed_at FROM visits WHERE id = $1 AND clinic_id = $2`, [id, clinicId]);
  return visit;
}

async function codesFor(visitId: string) {
  const rows = await query<VisitCode>(
    `SELECT vc.id, vc.code, vc.kind, vc.units, i.description
     FROM visit_codes vc LEFT JOIN icd10_codes i ON vc.kind = 'diagnosis' AND i.code = vc.code
     WHERE vc.visit_id = $1 ORDER BY vc.kind, vc.code`,
    [visitId],
  );
  return rows.map(row => ({ ...row, description: row.kind === 'procedure' ? PROCEDURES[row.code]?.description ?? null : row.description }));
}

export function checkClaim(codes: VisitCode[]) {
  const findings: { rule: string; message: string; code?: string }[] = [];
  const diagnoses = codes.filter(c => c.kind === 'diagnosis');
  const procedures = codes.filter(c => c.kind === 'procedure');

  if (diagnoses.length === 0) findings.push({ rule: 'missing', message: 'The claim has no diagnosis code.' });
  if (procedures.length === 0) findings.push({ rule: 'missing', message: 'The claim has no procedure code.' });

  for (const proc of procedures) {
    const known = PROCEDURES[proc.code];
    if (!known) {
      findings.push({ rule: 'unknown', code: proc.code, message: `${proc.code} is not a known procedure code.` });
      continue;
    }
    if (proc.units > known.maxUnits) {
      findings.push({ rule: 'units', code: proc.code, message: `${proc.code} is billed ${proc.units} times, the most allowed is ${known.maxUnits}.` });
    }
    const needs = NEEDS_DIAGNOSIS[proc.code];
    if (needs && !diagnoses.some(d => needs.includes(d.code))) {
      findings.push({ rule: 'pairing', code: proc.code, message: `${proc.code} (${known.description}) needs one of these diagnoses: ${needs.join(', ')}.` });
    }
  }
  for (const diag of diagnoses) {
    if (!diag.description) findings.push({ rule: 'unknown', code: diag.code, message: `${diag.code} is not a known diagnosis code.` });
  }
  for (const [a, b] of NOT_TOGETHER) {
    if (procedures.some(p => p.code === a) && procedures.some(p => p.code === b)) {
      findings.push({ rule: 'not-together', code: a, message: `${a} and ${b} cannot be billed on the same claim.` });
    }
  }
  return { clean: findings.length === 0, findings };
}

// The lists the screen picks from
codingRouter.get('/codes', async (_req, res) => {
  const diagnoses = await query(`SELECT code, description FROM icd10_codes ORDER BY code`);
  const procedures = Object.entries(PROCEDURES).map(([code, p]) => ({ code, description: p.description }));
  res.json({ diagnoses, procedures });
});

codingRouter.get('/visits/:id', async (req, res) => {
  const visit = await findVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  res.json({ codes: await codesFor(visit.id), billedAt: visit.billed_at });
});

codingRouter.post('/visits/:id/codes', async (req, res) => {
  const visit = await findVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  if (visit.billed_at) return res.status(409).json({ error: 'This visit is already billed.' });
  const code = String(req.body?.code || '').trim().toUpperCase();
  const kind = req.body?.kind;
  const units = Math.max(1, Math.floor(Number(req.body?.units || 1)));
  if (kind === 'diagnosis') {
    const [known] = await query(`SELECT code FROM icd10_codes WHERE code = $1`, [code]);
    if (!known) return res.status(400).json({ error: `${code} is not in the diagnosis code list.` });
  } else if (kind === 'procedure') {
    if (!PROCEDURES[code]) return res.status(400).json({ error: `${code} is not in the procedure code list.` });
  } else {
    return res.status(400).json({ error: 'Kind must be diagnosis or procedure.' });
  }
  await query(
    `INSERT INTO visit_codes (visit_id, code, kind, units) VALUES ($1, $2, $3, $4)
     ON CONFLICT (visit_id, kind, code) DO UPDATE SET units = EXCLUDED.units`,
    [visit.id, code, kind, units],
  );
  res.status(201).json({ codes: await codesFor(visit.id), billedAt: null });
});

codingRouter.delete('/visits/:id/codes/:codeId', async (req, res) => {
  const visit = await findVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  if (visit.billed_at) return res.status(409).json({ error: 'This visit is already billed.' });
  await query(`DELETE FROM visit_codes WHERE id = $1 AND visit_id = $2`, [req.params.codeId, visit.id]);
  res.json({ codes: await codesFor(visit.id), billedAt: null });
});

codingRouter.post('/visits/:id/claim-check', async (req, res) => {
  const visit = await findVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  res.json(checkClaim(await codesFor(visit.id)));
});

// Marks the visit billed. The claim has to pass the check first. Nothing is sent to a payer.
codingRouter.post('/visits/:id/bill', async (req, res) => {
  const visit = await findVisit(req.params.id, req.user.clinicId);
  if (!visit) return res.status(404).json({ error: 'Visit not found.' });
  if (visit.billed_at) return res.status(409).json({ error: 'This visit is already billed.' });
  const result = checkClaim(await codesFor(visit.id));
  if (!result.clean) return res.status(422).json({ error: 'Fix the claim before billing it.', ...result });
  const [row] = await query(`UPDATE visits SET billed_at = now() WHERE id = $1 RETURNING billed_at`, [visit.id]);
  res.json({ codes: await codesFor(visit.id), billedAt: row.billed_at });
});
