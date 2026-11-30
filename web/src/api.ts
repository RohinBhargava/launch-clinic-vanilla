const TOKEN_KEY = 'clinic_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method: options.method || (options.body ? 'POST' : 'GET'),
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    setToken(null);
    window.location.reload();
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export type User = { id: string; clinicId: string; email: string; name: string; role: string; clinicName: string };

export type Patient = { id: string; name: string; date_of_birth: string; phone: string | null; email: string | null; insured: boolean };

export type Visit = {
  id: string;
  patient_id: string | null;
  patient_name: string;
  scheduled_at: string;
  visit_type: string;
  duration_minutes: number;
  reason: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  note: string | null;
  reminder_sent_at: string | null;
  estimate_cents: number | null;
  summary: string | null;
  patient_insured: boolean;
};

export const visitTypes: Record<string, string> = {
  'new-patient': 'New patient',
  'follow-up': 'Follow-up',
  telehealth: 'Telehealth',
  procedure: 'Procedure',
};

export const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
export const money = (cents: number) => (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toFixed(2);
