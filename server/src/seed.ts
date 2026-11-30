import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { migrate, pool, query } from './db.js';

export const DEMO_PASSWORD = 'demo1234';

function at(daysFromToday: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export async function seed() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const clinics = [
    { name: 'Maple Street Clinic', email: 'frontdesk@maple.example.com', user: 'Marigold Fakewell' },
    { name: 'Harbor Family Practice', email: 'frontdesk@harbor.example.com', user: 'Bartholomew Notreal' },
  ];
  for (const c of clinics) {
    const [clinic] = await query(`INSERT INTO clinics (name) VALUES ($1) RETURNING id`, [c.name]);
    await query(`INSERT INTO users (clinic_id, email, name, password_hash) VALUES ($1, $2, $3, $4)`, [
      clinic.id,
      c.email,
      c.user,
      hash,
    ]);
    const patients = await query(
      `INSERT INTO patients (clinic_id, name, date_of_birth, phone, email, insured) VALUES
       ($1, 'Juniper Fakewell', '1984-03-12', '555-0101', 'juniper.fakewell@example.com', true),
       ($1, 'Otis Pretendson', '1971-11-02', '555-0102', 'otis.pretendson@example.com', false),
       ($1, 'Wren Madeupton', '1996-07-25', '555-0103', 'wren.madeupton@example.com', true)
       RETURNING id`,
      [clinic.id],
    );
    await query(
      `INSERT INTO visits (clinic_id, patient_id, scheduled_at, visit_type, duration_minutes, reason) VALUES
       ($1, $2, $5, 'follow-up', 30, 'Blood pressure check'),
       ($1, $3, $6, 'new-patient', 45, 'First visit'),
       ($1, $4, $7, 'telehealth', 20, 'Medication questions')`,
      [clinic.id, patients[0].id, patients[1].id, patients[2].id, at(0, 9), at(0, 14, 30), at(1, 10)],
    );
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

export async function seedIfEmpty() {
  const [{ count }] = await query(`SELECT count(*)::int AS count FROM clinics`);
  await seedProducts();
  if (count > 0) return;
  await seed();
  console.log(`Seeded demo data. Sign in with frontdesk@maple.example.com / ${DEMO_PASSWORD}`);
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
