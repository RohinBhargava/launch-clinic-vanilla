import { useState } from 'react';
import { api, setToken, type User } from '../api';

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="card login"
      onSubmit={async e => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const { token, user } = await api<{ token: string; user: User }>('/auth/login', { body: { email, password } });
          setToken(token);
          onLogin(user);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>Launch Clinic</h1>
      <p className="muted">Staff sign-in. Demo data only.</p>
      <label>
        Email
        <input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input type="password" required value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      <button className="primary" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
