import { useEffect, useState } from 'react';
import { api } from '../api';

type Code = { id: string; code: string; kind: 'diagnosis' | 'procedure'; units: number; description: string | null };
type State = { codes: Code[]; billedAt: string | null };
type Lists = { diagnoses: { code: string; description: string }[]; procedures: { code: string; description: string }[] };
type Check = { clean: boolean; findings: { rule: string; message: string }[] };

let listsCache: Lists | null = null;

export function Coding({ visitId }: { visitId: string }) {
  const [state, setState] = useState<State>({ codes: [], billedAt: null });
  const [lists, setLists] = useState<Lists | null>(listsCache);
  const [diagnosis, setDiagnosis] = useState('');
  const [procedure, setProcedure] = useState('');
  const [units, setUnits] = useState(1);
  const [check, setCheck] = useState<Check | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setCheck(null);
    setError('');
    api<State>(`/coding/visits/${visitId}`).then(setState).catch(err => setError(err.message));
    if (!listsCache) api<Lists>('/coding/codes').then(l => setLists((listsCache = l)));
  }, [visitId]);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const add = (kind: string, code: string, u = 1) =>
    run(async () => {
      setState(await api<State>(`/coding/visits/${visitId}/codes`, { body: { kind, code, units: u } }));
      setCheck(null);
    });

  const billed = !!state.billedAt;
  return (
    <>
      <h3>Medical codes {billed && <span className="pill completed">billed</span>}</h3>
      {state.codes.length === 0 && <p className="muted">No codes yet.</p>}
      {state.codes.map(c => (
        <div className="line" key={c.id}>
          <span>
            <strong className="mono">{c.code}</strong> {c.description} {c.kind === 'procedure' && c.units > 1 ? `× ${c.units}` : ''}
          </span>
          {!billed && (
            <button
              onClick={() =>
                run(async () => {
                  setState(await api<State>(`/coding/visits/${visitId}/codes/${c.id}`, { method: 'DELETE' }));
                  setCheck(null);
                })
              }
            >
              ×
            </button>
          )}
        </div>
      ))}
      {!billed && lists && (
        <>
          <div className="row" style={{ marginTop: 8 }}>
            <select value={diagnosis} onChange={e => setDiagnosis(e.target.value)} style={{ flex: 1, minWidth: 0 }}>
              <option value="">Diagnosis (ICD-10)…</option>
              {lists.diagnoses.map(d => (
                <option key={d.code} value={d.code}>
                  {d.code} {d.description}
                </option>
              ))}
            </select>
            <button disabled={!diagnosis} onClick={() => add('diagnosis', diagnosis).then(() => setDiagnosis(''))}>
              Add
            </button>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <select value={procedure} onChange={e => setProcedure(e.target.value)} style={{ flex: 1, minWidth: 0 }}>
              <option value="">Procedure (sample codes)…</option>
              {lists.procedures.map(p => (
                <option key={p.code} value={p.code}>
                  {p.code} {p.description}
                </option>
              ))}
            </select>
            <input type="number" min={1} max={9} value={units} onChange={e => setUnits(Number(e.target.value))} style={{ width: 60 }} />
            <button disabled={!procedure} onClick={() => add('procedure', procedure, units).then(() => (setProcedure(''), setUnits(1)))}>
              Add
            </button>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => run(async () => setCheck(await api<Check>(`/coding/visits/${visitId}/claim-check`, { method: 'POST' })))}>
              Check claim
            </button>
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  setState(await api<State>(`/coding/visits/${visitId}/bill`, { method: 'POST' }));
                  setCheck(null);
                })
              }
            >
              Mark as billed
            </button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {check && check.clean && <p className="ok">The claim looks clean.</p>}
      {check && !check.clean && (
        <ul className="error">
          {check.findings.map((f, i) => (
            <li key={i}>{f.message}</li>
          ))}
        </ul>
      )}
    </>
  );
}
