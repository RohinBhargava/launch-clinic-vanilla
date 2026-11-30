CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'front-desk',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_name text,
  scheduled_at timestamptz NOT NULL,
  visit_type text NOT NULL DEFAULT 'follow-up',
  duration_minutes int NOT NULL DEFAULT 30,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'scheduled',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visits_clinic_time ON visits (clinic_id, scheduled_at);

-- patients
CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  name text NOT NULL,
  date_of_birth date NOT NULL,
  phone text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patients_clinic ON patients (clinic_id);
ALTER TABLE visits ADD COLUMN IF NOT EXISTS patient_id uuid REFERENCES patients(id);

-- front desk: notes
ALTER TABLE visits ADD COLUMN IF NOT EXISTS note text;

-- reminders
ALTER TABLE visits ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz;

-- price estimates
ALTER TABLE patients ADD COLUMN IF NOT EXISTS insured boolean NOT NULL DEFAULT false;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS estimate_cents int;

-- AI summary of the note
ALTER TABLE visits ADD COLUMN IF NOT EXISTS summary text;
