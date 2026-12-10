// "Assign job": the form that replaces a line in the daily Google Sheet.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { JOB_TYPES, ROLE_LABEL, USERS } from '../data/mock';
import type { Priority } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { isStaff } from '../lib/workflow';
import { Icon } from './Icon';
import { useToast } from './ui';

const DUE = ['Today, 2:00 PM', 'Today, 6:00 PM', 'Today, 8:00 PM', 'Tomorrow, 12:00 PM', 'Tomorrow, 6:00 PM', 'Next week'];

export function AssignJobDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const user = useUser();
  const { dispatch } = useJobs();
  const toast = useToast();
  const members = USERS.filter((u) => !isStaff(u.role));
  const [form, setForm] = useState({ client: '', title: '', type: 'Hoarding', assigneeId: members[0].id, priority: 'normal' as Priority, due: DUE[4] });
  const [error, setError] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.client.trim() || !form.title.trim()) {
      setError('Add the client and the job name.');
      return;
    }
    const kind = JOB_TYPES.find((t) => t.type === form.type)?.kind ?? 'SM';
    dispatch({ type: 'create', by: user, job: { ...form, client: form.client.trim(), title: form.title.trim(), kind } });
    toast(`Assigned ${form.client.trim()} · ${form.title.trim()} to ${USERS.find((u) => u.id === form.assigneeId)?.name}`);
    setForm((f) => ({ ...f, client: '', title: '' }));
    setError('');
    onClose();
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="assign-title">
      <form className="dialog__panel bc-glass" onSubmit={submit} noValidate>
        <div>
          <div className="lbl">New job</div>
          <h2 id="assign-title" className="h2">Assign a job</h2>
        </div>
        <div className="form-grid">
          <label className="field">
            <span className="field-label">Client</span>
            <input className="input" value={form.client} onChange={set('client')} placeholder="RLD" list="clients" autoFocus />
            <datalist id="clients">{['G Square', 'Challani', 'RLD', 'GT', 'Solitaire', 'Sikkie', 'Smartflow', 'Mishri'].map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="field">
            <span className="field-label">Job type</span>
            <select className="select" value={form.type} onChange={set('type')}>
              {JOB_TYPES.map((t) => <option key={t.type}>{t.type}</option>)}
            </select>
          </label>
          <label className="field full">
            <span className="field-label">Job</span>
            <input className="input" value={form.title} onChange={set('title')} placeholder="Aura hoardings, new set (5)" />
          </label>
          <label className="field">
            <span className="field-label">Assign to</span>
            <select className="select" value={form.assigneeId} onChange={set('assigneeId')}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {ROLE_LABEL[m.role]}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Priority</span>
            <select className="select" value={form.priority} onChange={set('priority')}>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="rush">Rush</option>
            </select>
          </label>
          <label className="field full">
            <span className="field-label">Deadline</span>
            <select className="select" value={form.due} onChange={set('due')}>
              {DUE.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="bc-btn bc-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="bc-btn bc-btn--primary"><Icon name="plus" size={16} />Assign</button>
        </div>
      </form>
    </dialog>
  );
}
