// Your account: change password (forced after a reset) and sign out everywhere.
import { PASSWORD_MIN, ROLE_LABEL, type UserDTO } from '@cycle360/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PageHead, useToast } from '../components/ui';
import { api, ApiFailure } from '../lib/api';
import { useSession, useUser } from '../lib/session';

export function Account() {
  const user = useUser();
  const { setUser, signOut } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next.length < PASSWORD_MIN) return setError(`Use at least ${PASSWORD_MIN} characters.`);
    if (next !== again) return setError('The two new passwords don’t match.');
    setBusy(true);
    try {
      const r = await api.post<{ user: UserDTO }>('/auth/password', { current, next });
      setUser(r.user);
      toast('Password changed. Other devices were signed out.');
      setCurrent(''); setNext(''); setAgain(''); setError('');
      if (user.mustChangePassword) navigate('/');
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'Couldn’t change the password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead eyebrow={`${ROLE_LABEL[user.role]} · ${user.title}`} title="Your" accent="account"
        summary={user.mustChangePassword ? 'Set a new password to continue. Only you will know it.' : `${user.name} · ${user.email}`} />
      <section className="split">
        <form className="panel bc-glass split__main" style={{ gap: 14 }} onSubmit={submit} noValidate>
          <div><div className="lbl">Security</div><h2 className="h2" style={{ marginTop: 4 }}>{user.mustChangePassword ? 'Set your password' : 'Change password'}</h2></div>
          <label className="field"><span className="field-label">{user.mustChangePassword ? 'One-time password you were given' : 'Current password'}</span>
            <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label className="field"><span className="field-label">New password</span>
            <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <span className="caption">At least {PASSWORD_MIN} characters. A short sentence is easy to remember and hard to guess.</span></label>
          <label className="field"><span className="field-label">New password again</span>
            <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div><button type="submit" className="bc-btn bc-btn--primary" disabled={busy}><Icon name="key" size={16} />{busy ? 'Saving…' : 'Save new password'}</button></div>
        </form>
        {!user.mustChangePassword && (
          <div className="split__side">
            <div className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="lbl">Devices</div>
              <p className="small muted">Lost a laptop or signed in on a shared PC? Sign out everywhere, including this device.</p>
              <div><button type="button" className="bc-btn bc-btn--secondary" onClick={async () => { await signOut(true); navigate('/login'); }}><Icon name="logout" size={16} />Sign out of all devices</button></div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
