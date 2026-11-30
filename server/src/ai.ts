import OpenAI from 'openai';

export const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
export const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

export async function summarizeNote(note: string, patientName: string, visitType: string) {
  if (!openai) {
    return `(Sample summary, no AI key is set.) Thanks for coming in, ${patientName.split(' ')[0]}. Here is what we covered at your visit: ${note.slice(0, 200)}${note.length > 200 ? '…' : ''} If anything is unclear or you feel worse, please call the clinic.`;
  }
  const completion = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content:
          'You write short after-visit summaries for patients. Rewrite the clinic note in plain, friendly language a patient can understand, in 3 to 5 sentences. Do not add medical advice that is not in the note.',
      },
      { role: 'user', content: `Patient: ${patientName}\nVisit type: ${visitType}\nNote: ${note}` },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() || '';
}
