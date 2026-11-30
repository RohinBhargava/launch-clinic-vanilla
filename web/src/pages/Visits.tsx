import { useEffect, useState } from 'react';
import { api, day, time, visitTypes, type Visit } from '../api';
import { NewVisit } from './NewVisit';
import { VisitDetail } from './VisitDetail';

function VisitTable(props: { visits: Visit[]; showDay?: boolean; selected: string | null; onSelect: (id: string) => void }) {
  const { visits, showDay, selected, onSelect } = props;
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
          <tr key={v.id} className={v.id === selected ? 'clickable selected' : 'clickable'} onClick={() => onSelect(v.id)}>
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
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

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

  const side = adding || selected;
  return (
    <div className={side ? 'split' : ''}>
      <div>
        {error && <p className="error">{error}</p>}
        <section className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <h2 className="grow">Today</h2>
            <button
              className="primary"
              onClick={() => {
                setAdding(true);
                setSelected(null);
              }}
            >
              New visit
            </button>
          </div>
          <VisitTable visits={today} selected={selected} onSelect={id => (setSelected(id), setAdding(false))} />
        </section>
        <section className="card">
          <h2>Coming up</h2>
          <VisitTable visits={upcoming} showDay selected={selected} onSelect={id => (setSelected(id), setAdding(false))} />
        </section>
      </div>
      {adding && (
        <NewVisit
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            load();
          }}
        />
      )}
      {selected && !adding && <VisitDetail id={selected} onChanged={load} onClose={() => setSelected(null)} />}
    </div>
  );
}
