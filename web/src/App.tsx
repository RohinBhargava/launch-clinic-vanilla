import { useEffect, useState } from 'react';
import { api, getToken, setToken, type User } from './api';
import { Assistant } from './pages/Assistant';
import { Login } from './pages/Login';
import { Patients } from './pages/Patients';
import { Shop } from './pages/Shop';
import { Visits } from './pages/Visits';

const pages = [
  { id: 'visits', label: 'Visits', render: () => <Visits /> },
  { id: 'patients', label: 'Patients', render: () => <Patients /> },
  { id: 'assistant', label: 'Assistant', render: () => <Assistant /> },
  { id: 'shop', label: 'Shop', render: () => <Shop /> },
];

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());
  const [page, setPage] = useState(window.location.search.includes('order=') ? 'shop' : 'visits');

  useEffect(() => {
    if (!getToken()) return;
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="center muted">Loading…</p>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="shell">
      <header>
        <strong>Launch Clinic</strong>
        <span className="muted">{user.clinicName}</span>
        <nav>
          {pages.map(p => (
            <button key={p.id} className={p.id === page ? 'tab on' : 'tab'} onClick={() => setPage(p.id)}>
              {p.label}
            </button>
          ))}
        </nav>
        <span className="grow" />
        <span className="muted">{user.name}</span>
        <button
          onClick={() => {
            setToken(null);
            setUser(null);
            setPage('visits');
          }}
        >
          Sign out
        </button>
      </header>
      <main>{pages.find(p => p.id === page)?.render()}</main>
    </div>
  );
}
