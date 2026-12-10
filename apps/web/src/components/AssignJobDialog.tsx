// "Assign job": the form that replaces a line in the daily Google Sheet.
import { isStaff, type Priority } from '@cycle360/shared';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { dueLabel, istAt } from '../lib/present';
import { useJobs, useLookups, useTeam } from '../lib/store';
import { Icon } from './Icon';
import { useToast } from './ui';

type Due = { label: string; dueAt?: string; dueInHours?: number };

/** Deadline choices: today's slots still ahead, tomorrow, and "N working hours" (skips Sundays and after 8 PM). */
function deadlineChoices(now = new Date()): Due[] {
  const fixed: [number, number][] = [[0, 14], [0, 18], [0, 20], [1, 12], [1, 18]];
  const slots = fixed
    .map(([d, h]) => istAt(d, h, now))
    .filter((t) => t.getTime() > now.getTime() + 30 * 60_000)
    .map((t) => ({ label: dueLabel(t, now), dueAt: t.toISOString() }));
  return [...slots, { label: 'In 2 working days', dueInHours: 20 }, { label: 'In 1 working week', dueInHours: 60 }];
}

export function AssignJobDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { dispatch } = useJobs();
  const { users } = useTeam();
  const { jobTypes, clients } = useLookups();
  const toast = useToast();
  const members = users.filter((u) => u.isActive && !isStaff(u.role));
  const choices = useMemo(() => (open ? deadlineChoices() : []), [open]);
  const [form, setForm] = useState({ client: '', title: '', jobTypeId: '', assigneeId: '', priority: 'normal' as Priority, due: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: k === 'due' ? Number(e.target.value) : e.target.value }));
  const typeId = form.jobTypeId || jobTypes[0]?.id || '';
  const assigneeId = form.assigneeId || members[0]?.id || '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    const client = form.client.trim();
    const title = form.title.trim();
    if (!client || !title) return setError('Add the client and the job name.');
    if (!typeId || !assigneeId) return setError('Job types or team are still loading. Try again in a moment.');
    const due = choices[form.due] ?? choices[0];
    setBusy(true);
    const ok = await dispatch({
      type: 'create',
      job: { clientName: client, title, jobTypeId: typeId, assigneeId, priority: form.priority, dueAt: due.dueAt, dueInHours: due.dueInHours },
    });
    setBusy(false);
    if (!ok) return;
    toast(`Assigned ${client} · ${title} to ${members.find((m) => m.id === assigneeId)?.name}`);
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
            <datalist id="clients">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
          </label>
          <label className="field">
            <span className="field-label">Job type</span>
            <select className="select" value={typeId} onChange={set('jobTypeId')}>
              {jobTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="field full">
            <span className="field-label">Job</span>
            <input className="input" value={form.title} onChange={set('title')} placeholder="Aura hoardings, new set (5)" />
          </label>
          <label className="field">
            <span className="field-label">Assign to</span>
            <select className="select" value={assigneeId} onChange={set('assigneeId')}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.title}</option>)}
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
              {choices.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="bc-btn bc-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="bc-btn bc-btn--primary" disabled={busy}><Icon name="plus" size={16} />{busy ? 'Assigning…' : 'Assign'}</button>
        </div>
      </form>
    </dialog>
  );
}
