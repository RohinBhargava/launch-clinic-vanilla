import { useState } from 'react';
import { api } from '../api';

type Message = { role: 'user' | 'assistant'; content: string };

export function Assistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    if (!input.trim() || busy) return;
    const next: Message[] = [...messages, { role: 'user', content: input.trim() }];
    setMessages(next);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const { reply } = await api<{ reply: string }>('/assistant/chat', { body: { messages: next } });
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>Front-desk assistant</h2>
      <p className="muted">Ask it to find a patient, list visits, or cancel a visit.</p>
      <div className="chat">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.content}
          </div>
        ))}
        {busy && <div className="bubble assistant muted">Thinking…</div>}
      </div>
      {error && <p className="error">{error}</p>}
      <form
        className="row"
        onSubmit={e => {
          e.preventDefault();
          send();
        }}
      >
        <input className="grow" placeholder="Find Juniper" value={input} onChange={e => setInput(e.target.value)} />
        <button className="primary" disabled={busy}>
          Send
        </button>
      </form>
    </section>
  );
}
