import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { migrate, pool, query } from './db.js';

// Demo data only. Every person here is made up.
export const DEMO_PASSWORD = 'demo1234';

function at(daysFromToday: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, minute, 0, 0);
  return d;
}

type SeedPatient = { name: string; dob: string; phone: string; insured: boolean };
type SeedVisit = {
  patient: number;
  day: number;
  hour: number;
  minute?: number;
  type: string;
  minutes: number;
  reason: string;
  status?: string;
  note?: string;
  codes?: [string, string][];
};

const email = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;

const clinics: { name: string; user: { name: string; email: string }; patients: SeedPatient[]; visits: SeedVisit[] }[] = [
  {
    name: 'Maple Street Clinic',
    user: { name: 'Marigold Deskworth', email: 'frontdesk@maple.example.com' },
    patients: [
      { name: 'Juniper Fakewell', dob: '1984-03-12', phone: '555-0101', insured: true },
      { name: 'Otis Pretendson', dob: '1971-11-02', phone: '555-0102', insured: false },
      { name: 'Wren Madeupton', dob: '1996-07-25', phone: '555-0103', insured: true },
      { name: 'Barnaby Notreal', dob: '1958-01-30', phone: '555-0104', insured: true },
      { name: 'Clementine Sampleby', dob: '2001-09-14', phone: '555-0105', insured: false },
      { name: 'Fictional Fred Placeholder', dob: '1989-05-06', phone: '555-0106', insured: true },
    ],
    visits: [
      { patient: 0, day: 0, hour: 9, type: 'follow-up', minutes: 30, reason: 'Blood pressure check' },
      { patient: 1, day: 0, hour: 11, minute: 30, type: 'new-patient', minutes: 45, reason: 'First visit' },
      { patient: 2, day: 0, hour: 15, type: 'telehealth', minutes: 20, reason: 'Medication questions' },
      { patient: 3, day: 1, hour: 10, type: 'procedure', minutes: 60, reason: 'Ankle splint' },
      { patient: 4, day: 3, hour: 13, type: 'follow-up', minutes: 30, reason: 'Cough that will not go away' },
      {
        patient: 5,
        day: -1,
        hour: 14,
        type: 'follow-up',
        minutes: 30,
        reason: 'Diabetes follow-up',
        status: 'completed',
        note: 'Pt here for T2DM f/u. A1c drawn today. BP 128/82. Continue metformin 500mg BID. Discussed diet, walking 30 min daily. RTC 3 months.',
        codes: [
          ['diagnosis', 'E11.9'],
          ['procedure', 'V-EST'],
          ['procedure', 'P-A1C'],
        ],
      },
    ],
  },
  {
    name: 'Harbor Family Practice',
    user: { name: 'Bartholomew Deskman', email: 'frontdesk@harbor.example.com' },
    patients: [
      { name: 'Penelope Imaginary', dob: '1979-12-19', phone: '555-0107', insured: true },
      { name: 'Thaddeus Mockridge', dob: '1965-04-08', phone: '555-0108', insured: true },
      { name: 'Hazel Demoson', dob: '1993-02-27', phone: '555-0109', insured: false },
      { name: 'Ignatius Testerly', dob: '1950-08-15', phone: '555-0110', insured: true },
      { name: 'Posey Nobodie', dob: '2010-06-03', phone: '555-0111', insured: true },
      { name: 'Rufus Exampleton', dob: '1987-10-21', phone: '555-0112', insured: false },
    ],
    visits: [
      { patient: 0, day: 0, hour: 8, minute: 30, type: 'follow-up', minutes: 30, reason: 'Asthma check' },
      { patient: 1, day: 0, hour: 10, type: 'procedure', minutes: 45, reason: 'ECG' },
      { patient: 2, day: 0, hour: 16, type: 'new-patient', minutes: 60, reason: 'First visit, headaches' },
      { patient: 3, day: 1, hour: 9, type: 'follow-up', minutes: 30, reason: 'Cholesterol results' },
      { patient: 4, day: 1, hour: 14, type: 'follow-up', minutes: 15, reason: 'Flu shot' },
      { patient: 5, day: 2, hour: 11, type: 'telehealth', minutes: 20, reason: 'Back pain', status: 'cancelled' },
    ],
  },
];

export async function seed() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const c of clinics) {
    const [clinic] = await query(`INSERT INTO clinics (name) VALUES ($1) RETURNING id`, [c.name]);
    await query(`INSERT INTO users (clinic_id, email, name, password_hash) VALUES ($1, $2, $3, $4)`, [
      clinic.id,
      c.user.email,
      c.user.name,
      hash,
    ]);
    const patientIds: string[] = [];
    for (const p of c.patients) {
      const [row] = await query(
        `INSERT INTO patients (clinic_id, name, date_of_birth, phone, email, insured) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [clinic.id, p.name, p.dob, p.phone, email(p.name), p.insured],
      );
      patientIds.push(row.id);
    }
    for (const v of c.visits) {
      const [visit] = await query(
        `INSERT INTO visits (clinic_id, patient_id, scheduled_at, visit_type, duration_minutes, reason, status, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [clinic.id, patientIds[v.patient], at(v.day, v.hour, v.minute), v.type, v.minutes, v.reason, v.status || 'scheduled', v.note || null],
      );
      for (const [kind, code] of v.codes || []) {
        await query(`INSERT INTO visit_codes (visit_id, kind, code) VALUES ($1, $2, $3)`, [visit.id, kind, code]);
      }
    }
  }
}

export async function seedProducts() {
  await query(
    `INSERT INTO products (name, description, price_cents) VALUES
     ('Digital thermometer', 'Reads in ten seconds.', 1499),
     ('Blood pressure cuff', 'Upper-arm cuff with a large display.', 3999),
     ('Vitamin D3, 90 tablets', 'One a day.', 1299),
     ('Reusable ice pack', 'Soft gel pack with a cloth sleeve.', 899),
     ('First aid kit', 'Bandages, gauze, tape and wipes in a zip case.', 2499),
     ('Wrist brace', 'Adjustable, fits either hand.', 1899)
     ON CONFLICT (name) DO NOTHING`,
  );
}

// Runs when the API starts: loads the demo data the first time only.
export async function seedIfEmpty() {
  await seedProducts();
  const [{ count }] = await query(`SELECT count(*)::int AS count FROM clinics`);
  if (count > 0) return;
  await seed();
  console.log(`Seeded demo data. Sign in with frontdesk@maple.example.com or frontdesk@harbor.example.com / ${DEMO_PASSWORD}`);
}

// `pnpm seed` wipes everything and loads the demo data again.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await migrate();
  await query(`TRUNCATE clinics CASCADE`);
  await seedProducts();
  await seed();
  console.log('Demo data loaded.');
  await pool.end();
}
