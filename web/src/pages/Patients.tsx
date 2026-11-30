import { useEffect, useState } from 'react';
import { api, type Patient } from '../api';

const empty = { name: '', dateOfBirth: '', phone: '', email: '', insured: false };

export function Patients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');

  const load = (q = search) =>
    api<Patient[]>(`/patients?search=${encodeURIComponent(q)}`)
      .then(setPatients)
      .catch(err => setError(err.message));

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="split">
      <section className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 className="grow">Patients</h2>
          <input
            placeholder="Search name, email or phone"
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              load(e.target.value);
            }}
          />
        </div>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Date of birth</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Insured</th>
            </tr>
          </thead>
          <tbody>
            {patients.map(p => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="mono">{p.date_of_birth}</td>
                <td className="mono">{p.phone}</td>
                <td>{p.email}</td>
                <td>{p.insured ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {patients.length === 0 && <p className="muted">No patients found.</p>}
      </section>

      <form
        className="card"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        onSubmit={async e => {
          e.preventDefault();
          setError('');
          try {
            await api('/patients', { body: form });
            setForm(empty);
            load();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2>Add a patient</h2>
        <label>
          Name
          <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>
          Date of birth
          <input type="date" required value={form.dateOfBirth} onChange={e => setForm({ ...form, dateOfBirth: e.target.value })} />
        </label>
        <label>
          Phone
          <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
        </label>
        <label>
          Email
          <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.insured} onChange={e => setForm({ ...form, insured: e.target.checked })} />
          Has insurance
        </label>
        <button className="primary">Add patient</button>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
