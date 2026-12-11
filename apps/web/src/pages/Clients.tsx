// Clients (Admin, Super Admin): name, approval rule, brand colours and logo for the report templates, contacts.
import type { ClientDTO } from '@cycle360/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { PageHead, useToast } from '../components/ui';
import { api, ApiFailure, uploadRaw } from '../lib/api';
import { brand, brandVars, ClientLogo, mark } from '../lib/brand';

type Contact = { name: string; phone: string; email: string };
type Form = { name: string; adminApprovalEnough: boolean; brandPrimary: string | null; brandSecondary: string | null; contacts: Contact[] };
const blank: Form = { name: '', adminApprovalEnough: false, brandPrimary: null, brandSecondary: null, contacts: [] };
const LOGO_MAX = 5 * 1024 * 1024;

export function Clients() {
  const toast = useToast();
  const [clients, setClients] = useState<ClientDTO[] | null>(null);
  const [sel, setSel] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /** On a phone the editor sits under the list: bring it into view. */
  const pick = (id: string) => {
    setSel(id);
    requestAnimationFrame(() => { const f = formRef.current; if (f && f.getBoundingClientRect().top > window.innerHeight * 0.6) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  };

  const load = () => api.get<{ clients: ClientDTO[] }>('/clients').then((r) => setClients(r.clients)).catch(() => setClients([]));
  useEffect(() => { void load(); }, []);

  const current = clients?.find((c) => c.id === sel) ?? null;
  useEffect(() => {
    if (sel === 'new') setForm(blank);
    else if (current) setForm({ name: current.name, adminApprovalEnough: current.adminApprovalEnough, brandPrimary: current.brandPrimary, brandSecondary: current.brandSecondary, contacts: current.contacts.map(({ name, phone, email }) => ({ name, phone, email })) });
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, current?.id]);
  useEffect(() => { if (clients?.length && sel === null) setSel(clients[0].id); }, [clients, sel]);

  const replace = (c: ClientDTO) => setClients((list) => {
    const rest = (list ?? []).filter((x) => x.id !== c.id);
    return [...rest, c].sort((a, b) => a.name.localeCompare(b.name));
  });

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Give the client a name.');
    const contacts = form.contacts.filter((c) => c.name.trim() || c.phone.trim() || c.email.trim());
    if (contacts.some((c) => !c.name.trim())) return setError('Each contact needs a name.');
    setBusy(true);
    try {
      const body = { ...form, name: form.name.trim(), contacts };
      const r = sel === 'new'
        ? await api.post<{ client: ClientDTO }>('/clients', body)
        : await api.patch<{ client: ClientDTO }>(`/clients/${sel}`, body);
      replace({ ...r.client, jobsThisMonth: current?.jobsThisMonth ?? r.client.jobsThisMonth });
      setSel(r.client.id);
      toast(sel === 'new' ? `${r.client.name} added.` : 'Saved.');
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'That didn’t save. Try again.');
    } finally { setBusy(false); }
  }

  async function pickLogo(file: File | undefined) {
    if (!file || !current) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return toast('Use a PNG or JPG logo.', 'error');
    if (file.size > LOGO_MAX) return toast('The logo is over 5 MB. Use a smaller file.', 'error');
    setBusy(true);
    try {
      const r = await uploadRaw<{ client: ClientDTO }>(`/clients/${current.id}/logo`, file);
      replace({ ...r.client, jobsThisMonth: current.jobsThisMonth });
      toast('Logo updated.');
    } catch (err) { toast(err instanceof ApiFailure ? err.message : 'Upload failed.', 'error'); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function removeLogo() {
    if (!current) return;
    try { const r = await api.del<{ client: ClientDTO }>(`/clients/${current.id}/logo`); replace({ ...r.client, jobsThisMonth: current.jobsThisMonth }); }
    catch (err) { toast(err instanceof ApiFailure ? err.message : 'That didn’t work.', 'error'); }
  }

  const setContact = (i: number, k: keyof Contact, v: string) => setForm((f) => ({ ...f, contacts: f.contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const preview = { name: form.name || 'New client', brandPrimary: form.brandPrimary, brandSecondary: form.brandSecondary, logoUrl: sel === 'new' ? null : current?.logoUrl ?? null };
  const colours = brand(preview);

  return (
    <>
      <PageHead eyebrow="Studio" title="Clients" summary="Brand colours and logo set here are used by the monthly report PDF and PPT." />
      <section className="split">
        <div className="bc-glass panel--list split__main" style={{ gap: 0 }}>
          <div className="panel__head">
            <div><div className="lbl">{clients ? `${clients.length} clients` : 'Loading…'}</div></div>
            <button type="button" className="bc-btn bc-btn--primary bc-btn--sm bc-btn--round" onClick={() => pick('new')}><Icon name="plus" size={14} />New client</button>
          </div>
          {clients?.length === 0 && <div className="empty">No clients yet. Add the first one.</div>}
          {clients?.map((c) => (
            <button type="button" key={c.id} className={`p6-client${c.id === sel ? ' on' : ''}`} onClick={() => pick(c.id)} aria-current={c.id === sel}>
              <ClientLogo c={c} />
              <span className="p6-client__body"><b>{c.name}</b><span className="small muted">{c.jobsThisMonth} job{c.jobsThisMonth === 1 ? '' : 's'} this month · {c.adminApprovalEnough ? 'Admin only' : 'Admin + Super Admin'}</span></span>
              <span className="p6-sw" aria-hidden="true"><i style={{ background: brand(c).b1 }} /><i style={{ background: brand(c).b2 }} /></span>
            </button>
          ))}
        </div>

        <div className="split__side">
          {sel && (
            <form ref={formRef} className="panel bc-glass p6-edit" onSubmit={save} noValidate>
              <div className="lbl">{sel === 'new' ? 'New client' : 'Edit client'}</div>
              <label className="field">
                <span className="field-label">Name</span>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} autoFocus={sel === 'new'} />
              </label>

              {sel !== 'new' && current && (
                <div className="p6-logo-row">
                  <ClientLogo c={current} size={64} />
                  <div className="p6-logo-row__body">
                    <span className="field-label">Logo</span>
                    <span className="caption">PNG or JPG, up to 5 MB. A transparent PNG looks best.</span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm" disabled={busy} onClick={() => fileRef.current?.click()}>{current.logoUrl ? 'Change logo' : 'Upload logo'}</button>
                      {current.logoUrl && <button type="button" className="bc-btn bc-btn--ghost bc-btn--sm" onClick={removeLogo}>Remove</button>}
                    </div>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => pickLogo(e.target.files?.[0])} />
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {(['brandPrimary', 'brandSecondary'] as const).map((k, i) => (
                  <div key={k} className="field">
                    <span className="field-label">{i === 0 ? 'Main colour' : 'Second colour'}</span>
                    <label className="p6-color">
                      <input type="color" value={form[k] ?? (i === 0 ? colours.b1 : colours.b2)} onChange={(e) => setForm({ ...form, [k]: e.target.value.toUpperCase() })} aria-label={i === 0 ? 'Main colour' : 'Second colour'} />
                      <span>{form[k] ?? 'Not set'}</span>
                      {form[k] && <button type="button" className="p6-color__clear" onClick={() => setForm({ ...form, [k]: null })} aria-label="Clear colour">×</button>}
                    </label>
                  </div>
                ))}
              </div>
              {!form.brandPrimary && <p className="caption">No colours set: reports use 360 BC gold.</p>}

              <label className="check-row"><input type="checkbox" checked={form.adminApprovalEnough} onChange={(e) => setForm({ ...form, adminApprovalEnough: e.target.checked })} />
                <span><b>Admin approval is enough</b><span className="caption">Skip the Super Admin for this client’s jobs.</span></span></label>

              <div className="field">
                <span className="field-label">Contacts</span>
                {form.contacts.map((c, i) => (
                  <div key={i} className="p6-contact">
                    <input className="input" placeholder="Name" value={c.name} onChange={(e) => setContact(i, 'name', e.target.value)} aria-label="Contact name" />
                    <input className="input" placeholder="Phone" value={c.phone} onChange={(e) => setContact(i, 'phone', e.target.value)} aria-label="Contact phone" inputMode="tel" />
                    <input className="input" placeholder="Email" value={c.email} onChange={(e) => setContact(i, 'email', e.target.value)} aria-label="Contact email" inputMode="email" />
                    <button type="button" className="p6-color__clear" onClick={() => setForm({ ...form, contacts: form.contacts.filter((_, j) => j !== i) })} aria-label={`Remove ${c.name || 'contact'}`}>×</button>
                  </div>
                ))}
                {form.contacts.length < 10 && <button type="button" className="bc-btn bc-btn--ghost bc-btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ ...form, contacts: [...form.contacts, { name: '', phone: '', email: '' }] })}><Icon name="plus" size={13} />Add contact</button>}
              </div>

              <div className="lbl" style={{ marginTop: 4 }}>Report cover preview</div>
              <div className="p6-mini" style={brandVars(preview)}>
                <div className="p6-mini__band" />
                {preview.logoUrl ? <span className="p6-mark p6-mark--img"><img src={preview.logoUrl} alt="" /></span> : <span className="p6-mark">{mark(preview.name)}</span>}
                <span>{preview.name} · monthly report</span>
              </div>

              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" className="bc-btn bc-btn--primary bc-btn--round" disabled={busy}>{busy ? 'Saving…' : sel === 'new' ? 'Add client' : 'Save changes'}</button>
              {sel === 'new' && <p className="caption">Add the logo after saving.</p>}
            </form>
          )}
        </div>
      </section>
    </>
  );
}
