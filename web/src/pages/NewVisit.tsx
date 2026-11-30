import { useEffect, useState } from 'react';
import { api, visitTypes, type Patient } from '../api';

export function NewVisit({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [form, setForm] = useState({ patientId: '', when: '', visitType: 'follow-up', durationMinutes: 30, reason: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api<Patient[]>('/patients').then(setPatients).catch(err => setError(err.message));
  }, []);

  return (
    <form
      className="card"
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      onSubmit={async e => {
        e.preventDefault();
        setError('');
        try {
          await api('/visits', {
            body: {
              patientId: form.patientId,
              scheduledAt: new Date(form.when).toISOString(),
              visitType: form.visitType,
              durationMinutes: form.durationMinutes,
              reason: form.reason,
            },
          });
          onDone();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <div className="row">
        <h2 className="grow">New visit</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <label>
        Patient
        <select required value={form.patientId} onChange={e => setForm({ ...form, patientId: e.target.value })}>
          <option value="">Choose a patient</option>
          {patients.map(p => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.date_of_birth})
            </option>
          ))}
        </select>
      </label>
      <label>
        Day and time
        <input type="datetime-local" required value={form.when} onChange={e => setForm({ ...form, when: e.target.value })} />
      </label>
      <div className="row">
        <label>
          Visit type
          <select value={form.visitType} onChange={e => setForm({ ...form, visitType: e.target.value })}>
            {Object.entries(visitTypes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Minutes
          <input
            type="number"
            min={5}
            step={5}
            value={form.durationMinutes}
            onChange={e => setForm({ ...form, durationMinutes: Number(e.target.value) })}
          />
        </label>
      </div>
      <label>
        Reason
        <input value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} />
      </label>
      <button className="primary">Book visit</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
