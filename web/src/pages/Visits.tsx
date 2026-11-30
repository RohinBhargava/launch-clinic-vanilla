import { useEffect, useState } from 'react';
import { api, day, time, visitTypes, type Visit } from '../api';

function VisitTable({ visits, showDay }: { visits: Visit[]; showDay?: boolean }) {
  if (visits.length === 0) return <p className="muted">Nothing here.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>{showDay ? 'When' : 'Time'}</th>
          <th>Patient</th>
          <th>Visit</th>
          <th>Reason</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {visits.map(v => (
          <tr key={v.id}>
            <td className="mono">
              {showDay ? `${day(v.scheduled_at)} ` : ''}
              {time(v.scheduled_at)}
            </td>
            <td>{v.patient_name}</td>
            <td>
              {visitTypes[v.visit_type] || v.visit_type} · {v.duration_minutes} min
            </td>
            <td>{v.reason}</td>
            <td>
              <span className={`pill ${v.status}`}>{v.status}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Visits() {
  const [today, setToday] = useState<Visit[]>([]);
  const [upcoming, setUpcoming] = useState<Visit[]>([]);
  const [error, setError] = useState('');

  const load = () =>
    Promise.all([api<Visit[]>('/visits?range=today'), api<Visit[]>('/visits?range=upcoming')])
      .then(([t, u]) => {
        setToday(t);
        setUpcoming(u);
      })
      .catch(err => setError(err.message));

  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      {error && <p className="error">{error}</p>}
      <section className="card">
        <h2>Today</h2>
        <VisitTable visits={today} />
      </section>
      <section className="card">
        <h2>Coming up</h2>
        <VisitTable visits={upcoming} showDay />
      </section>
    </div>
  );
}
