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

-- shop
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  price_cents int NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS cart_items (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity int NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, product_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  user_id uuid NOT NULL REFERENCES users(id),
  total_cents int NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  stripe_session_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id),
  name text NOT NULL,
  quantity int NOT NULL,
  price_cents int NOT NULL
);

-- medical coding
CREATE TABLE IF NOT EXISTS icd10_codes (
  code text PRIMARY KEY,
  description text NOT NULL
);
INSERT INTO icd10_codes (code, description) VALUES
  ('I10', 'Essential (primary) hypertension'),
  ('E11.9', 'Type 2 diabetes mellitus without complications'),
  ('E78.5', 'Hyperlipidemia, unspecified'),
  ('J06.9', 'Acute upper respiratory infection, unspecified'),
  ('J45.909', 'Unspecified asthma, uncomplicated'),
  ('R05.9', 'Cough, unspecified'),
  ('R51.9', 'Headache, unspecified'),
  ('M54.50', 'Low back pain, unspecified'),
  ('K21.9', 'Gastro-esophageal reflux disease without esophagitis'),
  ('N39.0', 'Urinary tract infection, site not specified'),
  ('F41.1', 'Generalized anxiety disorder'),
  ('S93.401A', 'Sprain of unspecified ligament of right ankle, initial encounter'),
  ('Z00.00', 'Encounter for general adult medical examination without abnormal findings'),
  ('Z23', 'Encounter for immunization')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS visit_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  code text NOT NULL,
  kind text NOT NULL,
  units int NOT NULL DEFAULT 1,
  UNIQUE (visit_id, kind, code)
);
ALTER TABLE visits ADD COLUMN IF NOT EXISTS billed_at timestamptz;
