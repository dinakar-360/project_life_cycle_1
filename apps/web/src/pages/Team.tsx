// Team: who can sign in. The Super Admin adds people, resets passwords and turns access off; Admins can look.
import { PASSWORD_MIN, ROLE_LABEL, type Role, type UserDTO } from '@cycle360/shared';
import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Avatar, Badge, PageHead, useToast } from '../components/ui';
import { api, ApiFailure } from '../lib/api';
import { useUser } from '../lib/session';
import { useTeam } from '../lib/store';
import { shortDate } from '../lib/present';

const TITLES = ['Designer', 'Video editor', 'Retoucher', 'Admin', 'Super Admin'];

export function Team() {
  const me = useUser();
  const { users, reload } = useTeam();
  const toast = useToast();
  const isSuper = me.role === 'super_admin';
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'member' as Role, title: 'Designer', tempPassword: '' });
  const [error, setError] = useState('');

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.includes('@')) return setError('Enter a name and a work email.');
    if (form.tempPassword.length < PASSWORD_MIN) return setError(`The one-time password needs at least ${PASSWORD_MIN} characters.`);
    try {
      await api.post('/users', form);
      toast(`${form.name} added. Give them the one-time password; they’ll set their own on first sign-in.`);
      setForm({ name: '', email: '', role: 'member', title: 'Designer', tempPassword: '' });
      setAdding(false); setError('');
      reload();
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'Couldn’t add that person.');
    }
  }

  async function run(fn: () => Promise<unknown>, done: string) {
    try { await fn(); toast(done); reload(); } catch (err) { toast(err instanceof ApiFailure ? err.message : 'That didn’t work.', 'error'); }
  }

  function reset(u: UserDTO) {
    const temp = window.prompt(`New one-time password for ${u.name} (at least ${PASSWORD_MIN} characters). They’ll be asked to change it.`);
    if (!temp) return;
    if (temp.length < PASSWORD_MIN) return toast(`Use at least ${PASSWORD_MIN} characters.`, 'error');
    run(() => api.post(`/users/${u.id}/reset-password`, { tempPassword: temp }), `${u.name}’s password reset. They’ve been signed out everywhere.`);
  }

  const active = users.filter((u) => u.isActive);
  return (
    <>
      <PageHead eyebrow="Studio" title="The" accent="team"
        summary={`${active.length} people can sign in.${isSuper ? '' : ' Only the Super Admin can change access.'}`}
        actions={isSuper ? <button className="bc-btn bc-btn--primary" onClick={() => setAdding((a) => !a)}><Icon name="plus" size={16} />Add person</button> : undefined} />

      {adding && (
        <form className="panel bc-glass" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }} onSubmit={add} noValidate>
          <label className="field"><span className="field-label">Name</span><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field"><span className="field-label">Work email</span><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="field"><span className="field-label">Access</span>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="member">Member (own jobs only)</option><option value="admin">Admin</option><option value="super_admin">Super Admin</option>
            </select></label>
          <label className="field"><span className="field-label">Title</span>
            <select className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}>{TITLES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="field"><span className="field-label">One-time password</span><input className="input" type="text" autoComplete="off" value={form.tempPassword} onChange={(e) => setForm({ ...form, tempPassword: e.target.value })} /></label>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <button type="submit" className="bc-btn bc-btn--primary">Add</button>
            <button type="button" className="bc-btn bc-btn--ghost" onClick={() => { setAdding(false); setError(''); }}>Cancel</button>
          </div>
          {error && <p className="field-error" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</p>}
        </form>
      )}

      <section className="panel bc-glass">
        <div className="lbl" style={{ marginBottom: 8 }}>People</div>
        {users.map((u) => (
          <div key={u.id} className="row" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderTop: '1px solid var(--line)', opacity: u.isActive ? 1 : 0.55 }}>
            <Avatar name={u.name} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="body-strong">{u.name} {u.id === me.id && <span className="caption">(you)</span>}</div>
              <div className="caption">{u.title} · {u.email} · {u.lastLoginAt ? `last sign-in ${shortDate(new Date(u.lastLoginAt))}` : 'never signed in'}</div>
            </div>
            <Badge tone={u.role === 'member' ? 'neutral' : 'client'} small>{ROLE_LABEL[u.role]}</Badge>
            {!u.isActive && <Badge tone="cancelled" small>No access</Badge>}
            {u.isActive && u.mustChangePassword && <Badge tone="changes" small>Password pending</Badge>}
            {isSuper && u.id !== me.id && (
              <div style={{ display: 'flex', gap: 6 }}>
                {u.isActive && <button className="bc-btn bc-btn--ghost bc-btn--sm" onClick={() => reset(u)}>Reset password</button>}
                <button className="bc-btn bc-btn--secondary bc-btn--sm"
                  onClick={() => (u.isActive && !window.confirm(`Turn off ${u.name}’s access? They’ll be signed out everywhere. Their jobs and history stay.`) ? null
                    : run(() => api.patch(`/users/${u.id}`, { isActive: !u.isActive }), u.isActive ? `${u.name} can no longer sign in.` : `${u.name} can sign in again.`))}>
                  {u.isActive ? 'Turn off access' : 'Restore access'}
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
