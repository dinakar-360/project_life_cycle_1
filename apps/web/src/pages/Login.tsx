import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import logoDark from '../assets/logos/360bc-logo-on-dark.png';
import logoLight from '../assets/logos/360bc-logo-on-light.png';
import { Blobs } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { DEMO_ACCOUNTS } from '../data/mock';
import { useSession } from '../lib/session';

export function Login() {
  const { user, signIn, theme, toggleTheme } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function go(e: string, p: string) {
    if (!e.trim()) return setError('Enter your work email.');
    if (!p) return setError('Enter your password.');
    setBusy(true);
    setError((await signIn(e.trim(), p)) ?? '');
    setBusy(false);
  }
  const submit = (ev: FormEvent) => { ev.preventDefault(); go(email, password); };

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
          <button type="submit" className="bc-btn bc-btn--primary bc-btn--lg" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="caption">Forgot your password? Ask the Super Admin to reset it.</p>
          {DEMO_ACCOUNTS && ((demo) => (
            <div className="notice">
              <b style={{ color: 'var(--ink)' }}>Development build.</b> Sign in as a demo account:
              <div className="demo-users" style={{ marginTop: 10 }}>
                {demo.people.map(([label, mail]) => (
                  <button key={mail} type="button" className="bc-btn bc-btn--secondary bc-btn--sm bc-btn--round" disabled={busy} onClick={() => go(mail, demo.password)}>{label}</button>
                ))}
              </div>
            </div>
          ))(DEMO_ACCOUNTS)}
        </form>
      </div>
    </div>
  );
}
