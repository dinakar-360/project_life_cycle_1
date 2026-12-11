// The bell: notification list, unread count, and the switch for desktop pop-ups.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive } from '../lib/live';
import { Icon, type IconName } from './Icon';
import { notificationLink } from '../lib/desktop';

const LOOK: Record<string, { icon: IconName; tone: string }> = {
  review: { icon: 'approvals', tone: 'review' },
  assigned: { icon: 'jobs', tone: 'neutral' },
  changes: { icon: 'loop', tone: 'urgent' },
  client_changes: { icon: 'loop', tone: 'urgent' },
  client_approved: { icon: 'check', tone: 'approved' },
  due_soon: { icon: 'clock', tone: 'review' },
  overdue: { icon: 'alert', tone: 'urgent' },
  daily_summary: { icon: 'stats', tone: 'neutral' },
  'system.alert': { icon: 'alert', tone: 'urgent' },
  'system.ok': { icon: 'check', tone: 'approved' },
};

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`;
}

export function Bell() {
  const { notifications, unread, markRead, popups, enablePopups } = useLive();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button type="button" className="icon-btn top-ib" aria-haspopup="dialog" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={18} />
        {unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif notif--pop" role="dialog" aria-label="Notifications">
          <div className="notif__head">
            <b>Notifications</b>
            {unread > 0 && <span className="bc-badge bc-badge--urgent bc-badge--sm"><i />{unread} new</span>}
            {unread > 0 && <button type="button" className="link-btn" onClick={() => markRead()}>Mark all read</button>}
          </div>
          {popups === 'default' && (
            <div className="notif__ask"><Icon name="bell" size={16} /><span>Get a pop-up on this computer when something needs you?</span>
              <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" onClick={enablePopups}>Turn on</button></div>
          )}
          {popups === 'denied' && <div className="notif__ask small"><span>Pop-ups are blocked for this site. Allow notifications in the browser’s site settings to get them.</span></div>}
          <div className="notif__list">
            {notifications.length === 0 && <div className="empty small">Nothing yet. New jobs, reviews and deadlines show up here.</div>}
            {notifications.map((n) => {
              const look = LOOK[n.type] ?? { icon: 'bell' as IconName, tone: 'neutral' };
              return (
                <button type="button" key={n.id} className={`notif__row${n.readAt ? '' : ' unread'}`}
                  onClick={() => { if (!n.readAt) void markRead([n.id]); setOpen(false); const to = notificationLink(n); if (to) navigate(to); }}>
                  <span className={`notif__icon tone-${look.tone}`}><Icon name={look.icon} size={16} /></span>
                  <span className="notif__text"><b>{n.title}</b>{n.body && <span className="small muted">{n.body}</span>}</span>
                  <span className="small muted notif__ago">{ago(n.createdAt)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** "Live" / "Reconnecting…" dot for the top bar. */
export function LiveChip() {
  const { status } = useLive();
  return (
    <span className={`live-chip live-chip--${status}`} role="status" title={status === 'live' ? 'Changes from others appear instantly' : 'Lost the live connection; trying again'}>
      <i className={status === 'live' ? 'ok' : 'wait'} />{status === 'live' ? 'Live' : status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
    </span>
  );
}
