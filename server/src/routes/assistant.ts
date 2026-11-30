import { Router } from 'express';
import type OpenAI from 'openai';
import { MODEL, openai } from '../ai.js';
import { query } from '../db.js';
import { cancelVisit } from './visits.js';

export const assistantRouter = Router();

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'search_patients',
      description: 'Look up patients in this clinic by name, email or phone.',
      parameters: {
        type: 'object',
        properties: { search: { type: 'string', description: 'Part of a name, email or phone number' } },
        required: ['search'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_visits',
      description: 'List visits in this clinic. Can filter by patient, by date range and by status.',
      parameters: {
        type: 'object',
        properties: {
          patientId: { type: 'string' },
          from: { type: 'string', description: 'ISO date or datetime' },
          to: { type: 'string', description: 'ISO date or datetime' },
          status: { type: 'string', enum: ['scheduled', 'completed', 'cancelled'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancel_visit',
      description: 'Cancel a scheduled visit by its id.',
      parameters: { type: 'object', properties: { visitId: { type: 'string' } }, required: ['visitId'] },
    },
  },
];

async function searchPatients(clinicId: string, search: string) {
  return query(
    `SELECT id, name, to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth, phone, email FROM patients
     WHERE clinic_id = $1 AND (name ILIKE $2 OR email ILIKE $2 OR phone ILIKE $2) ORDER BY name LIMIT 20`,
    [clinicId, `%${search}%`],
  );
}

async function listVisits(clinicId: string, args: { patientId?: string; from?: string; to?: string; status?: string }) {
  const params: unknown[] = [clinicId];
  let where = `v.clinic_id = $1`;
  if (args.patientId) {
    params.push(args.patientId);
    where += ` AND v.patient_id = $${params.length}`;
  }
  if (args.from) {
    params.push(new Date(args.from));
    where += ` AND v.scheduled_at >= $${params.length}`;
  }
  if (args.to) {
    params.push(new Date(args.to));
    where += ` AND v.scheduled_at <= $${params.length}`;
  }
  if (args.status) {
    params.push(args.status);
    where += ` AND v.status = $${params.length}`;
  }
  return query(
    `SELECT v.id, p.name AS patient_name, v.scheduled_at, v.visit_type, v.duration_minutes, v.reason, v.status
     FROM visits v LEFT JOIN patients p ON p.id = v.patient_id WHERE ${where} ORDER BY v.scheduled_at LIMIT 50`,
    params,
  );
}

async function runTool(clinicId: string, name: string, args: any) {
  if (name === 'search_patients') return searchPatients(clinicId, String(args.search || ''));
  if (name === 'list_visits') return listVisits(clinicId, args);
  if (name === 'cancel_visit') {
    const ok = await cancelVisit(String(args.visitId), clinicId);
    return ok ? { cancelled: true, visitId: args.visitId } : { cancelled: false, error: 'No scheduled visit with that id.' };
  }
  return { error: `Unknown tool ${name}` };
}

const describeVisit = (v: any) =>
  `${new Date(v.scheduled_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · ${v.patient_name} · ${v.visit_type} · ${v.status} (id ${v.id})`;

// Used when there is no OpenAI key: a few keyword rules over the same tools.
async function cannedReply(clinicId: string, text: string) {
  const lower = text.toLowerCase();
  const id = text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (lower.includes('cancel')) {
    if (!id) return 'Tell me the id of the visit to cancel. Ask me to "list visits" to see the ids.';
    const result: any = await runTool(clinicId, 'cancel_visit', { visitId: id });
    return result.cancelled ? `Done. Visit ${id} is cancelled.` : `I could not cancel that: ${result.error}`;
  }
  if (lower.includes('visit')) {
    const visits = await listVisits(clinicId, { from: new Date().toISOString().slice(0, 10), status: 'scheduled' });
    if (!visits.length) return 'There are no scheduled visits from today on.';
    return `Scheduled visits from today:\n${visits.map(describeVisit).join('\n')}`;
  }
  const term = text
    .replace(/^(find|look up|lookup|search for|search|who is)\s+/i, '')
    .replace(/^patients?\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim();
  const patients = await searchPatients(clinicId, term);
  if (!patients.length) {
    return `I did not find a patient matching "${term}". (No AI key is set, so I only understand: find <name>, list visits, cancel visit <id>.)`;
  }
  return patients.map(p => `${p.name} · born ${p.date_of_birth} · ${p.phone || 'no phone'} · ${p.email || 'no email'}`).join('\n');
}

// POST /api/assistant/chat { messages: [{ role, content }] }
assistantRouter.post('/chat', async (req, res) => {
  const history = Array.isArray(req.body?.messages) ? req.body.messages : [];
  if (!history.length) return res.status(400).json({ error: 'Send at least one message.' });
  const clinicId = req.user.clinicId;

  if (!openai) {
    const last = history[history.length - 1];
    return res.json({ reply: await cannedReply(clinicId, String(last.content || '')), toolCalls: [], model: 'canned' });
  }

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content: `You are the front-desk assistant for a clinic. Today is ${new Date().toISOString()}. Use the tools to look up patients and visits and to cancel visits. Be brief.`,
    },
    ...history.map((m: any) => ({ role: m.role, content: String(m.content) })),
  ];
  const toolCalls: { name: string; args: unknown }[] = [];

  for (let step = 0; step < 6; step++) {
    const completion = await openai.chat.completions.create({ model: MODEL, messages, tools });
    const message = completion.choices[0].message;
    messages.push(message);
    if (!message.tool_calls?.length) {
      return res.json({ reply: message.content, toolCalls, model: MODEL });
    }
    for (const call of message.tool_calls) {
      if (call.type !== 'function') continue;
      const args = JSON.parse(call.function.arguments || '{}');
      toolCalls.push({ name: call.function.name, args });
      const result = await runTool(clinicId, call.function.name, args);
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  res.json({ reply: 'I could not finish that. Try asking in a simpler way.', toolCalls, model: MODEL });
});
