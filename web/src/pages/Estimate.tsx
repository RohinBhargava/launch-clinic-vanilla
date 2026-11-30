import { useEffect, useState } from 'react';
import { api, money, type Visit } from '../api';

type Result = { totalCents: number; lines: { label: string; cents: number }[] };

export function Estimate({ visit, onChanged }: { visit: Visit; onChanged: () => void }) {
  const [insured, setInsured] = useState(visit.patient_insured);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setResult(null);
    setInsured(visit.patient_insured);
  }, [visit.id]);

  return (
    <>
      <h3>Price estimate</h3>
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={insured} onChange={e => setInsured(e.target.checked)} />
          Patient is insured
        </label>
        <button
          onClick={async () => {
            setError('');
            try {
              setResult(await api<Result>(`/visits/${visit.id}/estimate`, { body: { insured } }));
              onChanged();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          Get estimate
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {result ? (
        <div style={{ marginTop: 8 }}>
          {result.lines.map((line, i) => (
            <div className="line" key={i}>
              <span>{line.label}</span>
              <span className="mono">{money(line.cents)}</span>
            </div>
          ))}
          <div className="line total">
            <span>Estimate</span>
            <span className="mono">{money(result.totalCents)}</span>
          </div>
        </div>
      ) : (
        visit.estimate_cents != null && <p className="muted">Saved estimate: {money(visit.estimate_cents)}</p>
      )}
    </>
  );
}
