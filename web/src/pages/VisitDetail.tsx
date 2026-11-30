import { useEffect, useState } from 'react';
import { Coding } from './Coding';
import { Estimate } from './Estimate';
import { api, day, time, visitTypes, type Visit } from '../api';

export function VisitDetail({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

  const update = (v: Visit) => {
    setVisit(v);
    setNote(v.note || '');
    onChanged();
  };

  useEffect(() => {
    setVisit(null);
    setError('');
    api<Visit>(`/visits/${id}`)
      .then(v => {
        setVisit(v);
        setNote(v.note || '');
      })
      .catch(err => setError(err.message));
  }, [id]);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setSaved(false);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <aside className="card">
      <div className="row">
        <h2 className="grow">{visit ? visit.patient_name : 'Visit'}</h2>
        <button onClick={onClose}>Close</button>
      </div>
      {error && <p className="error">{error}</p>}
      {visit && (
        <>
          <p>
            {day(visit.scheduled_at)} {time(visit.scheduled_at)} · {visitTypes[visit.visit_type] || visit.visit_type} ·{' '}
            {visit.duration_minutes} min <span className={`pill ${visit.status}`}>{visit.status}</span>
          </p>
          <p className="muted">{visit.reason}</p>

          {visit.status === 'scheduled' && (
            <div className="row">
              <button
                onClick={() =>
                  run(async () => {
                    const result = await api<{ visit: Visit }>(`/visits/${id}/remind`, { method: 'POST' });
                    update(result.visit);
                  })
                }
              >
                Send reminder now
              </button>
              {visit.reminder_sent_at && (
                <span className="muted">
                  Reminder sent {day(visit.reminder_sent_at)} {time(visit.reminder_sent_at)}
                </span>
              )}
            </div>
          )}

          <Estimate visit={visit} onChanged={onChanged} />

          <h3>Note</h3>
          <textarea style={{ width: '100%' }} value={note} maxLength={2000} onChange={e => setNote(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button
              onClick={() =>
                run(async () => {
                  update(await api<Visit>(`/visits/${id}/note`, { method: 'PUT', body: { note } }));
                  setSaved(true);
                })
              }
            >
              Save note
            </button>
            <button
              disabled={!visit.note || summarizing}
              onClick={() =>
                run(async () => {
                  setSummarizing(true);
                  try {
                    update(await api<Visit>(`/visits/${id}/summary`, { method: 'POST' }));
                  } finally {
                    setSummarizing(false);
                  }
                })
              }
            >
              {summarizing ? 'Writing…' : 'Summarize for patient'}
            </button>
            {saved && <span className="ok">Saved</span>}
            <span className="grow" />
            {visit.status === 'scheduled' && (
              <button
                className="danger"
                onClick={() => {
                  if (!confirm('Cancel this visit?')) return;
                  run(async () => update(await api<Visit>(`/visits/${id}/cancel`, { method: 'POST' })));
                }}
              >
                Cancel visit
              </button>
            )}
          </div>
          {visit.status !== 'cancelled' && <Coding visitId={visit.id} />}

          {visit.summary && (
            <>
              <h3>Summary for the patient</h3>
              <p>{visit.summary}</p>
            </>
          )}
        </>
      )}
    </aside>
  );
}
