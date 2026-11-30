import sgMail from '@sendgrid/mail';
import twilio from 'twilio';
import { query } from './db.js';

const {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_FROM_NUMBER,
  SENDGRID_API_KEY,
  SENDGRID_FROM_EMAIL = 'reminders@example.com',
} = process.env;

const twilioClient = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;
if (SENDGRID_API_KEY) sgMail.setApiKey(SENDGRID_API_KEY);

type DueVisit = {
  id: string;
  scheduled_at: Date;
  patient_name: string;
  phone: string | null;
  email: string | null;
  clinic_name: string;
};

async function sendSms(to: string, body: string) {
  if (!twilioClient || !TWILIO_FROM_NUMBER) {
    console.log(`[reminder] (no Twilio keys, not sent) SMS to ${to}: ${body}`);
    return false;
  }
  await twilioClient.messages.create({ to, from: TWILIO_FROM_NUMBER, body });
  return true;
}

async function sendEmail(to: string, subject: string, text: string) {
  if (!SENDGRID_API_KEY) {
    console.log(`[reminder] (no SendGrid key, not sent) Email to ${to}: ${subject} | ${text}`);
    return false;
  }
  await sgMail.send({ to, from: SENDGRID_FROM_EMAIL, subject, text });
  return true;
}

export async function sendReminder(visit: DueVisit) {
  const when = new Date(visit.scheduled_at).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  const text = `Hi ${visit.patient_name}, this is a reminder of your visit at ${visit.clinic_name} on ${when}. Call us if you need to reschedule.`;
  const result = { sms: false, email: false };
  try {
    if (visit.phone) result.sms = await sendSms(visit.phone, text);
  } catch (err) {
    console.error(`[reminder] SMS failed for visit ${visit.id}`, err);
  }
  try {
    if (visit.email) result.email = await sendEmail(visit.email, `Your visit at ${visit.clinic_name}`, text);
  } catch (err) {
    console.error(`[reminder] Email failed for visit ${visit.id}`, err);
  }
  await query(`UPDATE visits SET reminder_sent_at = now() WHERE id = $1`, [visit.id]);
  return result;
}

const DUE_SELECT = `
  SELECT v.id, v.scheduled_at, p.name AS patient_name, p.phone, p.email, c.name AS clinic_name
  FROM visits v JOIN patients p ON p.id = v.patient_id JOIN clinics c ON c.id = v.clinic_id`;

export async function getReminderVisit(id: string, clinicId: string) {
  const [visit] = await query<DueVisit>(`${DUE_SELECT} WHERE v.id = $1 AND v.clinic_id = $2`, [id, clinicId]);
  return visit;
}

// Finds every scheduled visit that happens tomorrow and has not been reminded yet.
export async function sendDueReminders() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const due = await query<DueVisit>(
    `${DUE_SELECT} WHERE v.status = 'scheduled' AND v.reminder_sent_at IS NULL AND v.scheduled_at >= $1 AND v.scheduled_at < $2`,
    [start, end],
  );
  for (const visit of due) await sendReminder(visit);
  if (due.length) console.log(`[reminder] processed ${due.length} reminder(s)`);
  return due.length;
}

export function startReminderTimer() {
  const minutes = Number(process.env.REMINDER_INTERVAL_MINUTES || 15);
  const run = () => sendDueReminders().catch(err => console.error('[reminder] job failed', err));
  setTimeout(run, 5000);
  setInterval(run, minutes * 60 * 1000);
}
