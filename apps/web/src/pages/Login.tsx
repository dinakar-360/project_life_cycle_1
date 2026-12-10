import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import logoDark from '../assets/logos/360bc-logo-on-dark.png';
import logoLight from '../assets/logos/360bc-logo-on-light.png';
import { Blobs } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { ROLE_LABEL, USERS } from '../data/mock';
import { useSession } from '../lib/session';

const DEMO = ['sa', 'dinakar', 'hem', 'ram'];

export function Login() {
  const { user, signIn, theme, toggleTheme } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (user) return <Navigate to="/" replace />;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return setError('Enter your work email.');
    if (!signIn(email)) return setError('That email isn’t on the studio team. Check it, or ask the Super Admin.');
    navigate('/');
  }

  return (
    <div className="liquid">
      <Blobs />
      <div className="login">
        <form className="login__card bc-glass" onSubmit={submit} noValidate>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <img className="login__logo" src={theme === 'dark' ? logoDark : logoLight} alt="360 BC The Brand Club" />
            <button type="button" className="bc-btn bc-btn--ghost bc-btn--round" onClick={toggleTheme} aria-label="Switch theme" style={{ padding: 10 }}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
          </div>
          <div>
            <div className="lbl">Cycle 360 · project life cycle</div>
            <h1 className="h2" style={{ fontSize: 34, marginTop: 6 }}>Sign in to <span className="bc-gradient-text">Cycle 360</span></h1>
          </div>
          <label className="field">
            <span className="field-label">Work email</span>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@360bc.local" />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button type="submit" className="bc-btn bc-btn--primary bc-btn--lg">Sign in</button>
          <div className="notice">
            <b style={{ color: 'var(--ink)' }}>Preview build.</b> Passwords aren’t checked yet; real sign-in arrives in Phase 3. Pick a role to look around:
            <div className="demo-users" style={{ marginTop: 10 }}>
              {DEMO.map((id) => {
                const u = USERS.find((x) => x.id === id)!;
                return (
                  <button key={id} type="button" className="bc-btn bc-btn--secondary bc-btn--sm bc-btn--round" onClick={() => { signIn(u.email); navigate('/'); }}>
                    {u.name === 'Studio head' ? 'Super Admin' : `${u.name} · ${ROLE_LABEL[u.role]}`}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
