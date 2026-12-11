// Super Admin: server health, backups, NAS space and the desktop installers (Phase 7).
import type { SystemDTO } from '@cycle360/shared';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { Badge, PageHead, useToast } from '../components/ui';
import { api, ApiFailure } from '../lib/api';
import { desktop } from '../lib/desktop';

const size = (b: number) => (b >= 1e12 ? `${(b / 1e12).toFixed(1)} TB` : `${Math.round(b / 1e9)} GB`);
const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function uptime(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m >= 1440 ? `${Math.floor(m / 1440)} d` : m >= 60 ? `${Math.floor(m / 60)} h` : `${m} min`;
}

export function System() {
  const toast = useToast();
  const [sys, setSys] = useState<SystemDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setSys(await api.get<SystemDTO>('/system')); setError(''); }
    catch (e) { setError(e instanceof ApiFailure ? e.message : 'Could not load the system status.'); }
  }, []);
  useEffect(() => { void load(); const t = window.setInterval(() => void load(), 60_000); return () => window.clearInterval(t); }, [load]);

  async function checkNow() {
    setBusy(true);
    try { await api.post('/system/check'); await load(); toast('Checked just now.'); }
    catch (e) { toast(e instanceof ApiFailure ? e.message : 'Check failed.', 'error'); }
    finally { setBusy(false); }
  }

  const failing = sys?.checks.filter((c) => !c.ok).length ?? 0;
  const d = desktop();

  return (
    <>
      <PageHead eyebrow="Super Admin" title="System" accent="health"
        summary={sys ? (failing ? `${failing} ${failing === 1 ? 'thing needs' : 'things need'} attention.` : 'Everything checked is working.') : 'Server, NAS, backups and the desktop app.'}
        actions={<button type="button" className="bc-btn bc-btn--secondary bc-btn--round" disabled={busy} onClick={checkNow}><Icon name="loop" size={16} />{busy ? 'Checking…' : 'Check now'}</button>} />
      {error && <p className="field-error">{error}</p>}
      {sys && <>
        {!sys.offsiteBackup && (
          <div className="sys-warn bc-glass" role="note">
            <Icon name="alert" size={18} />
            <span><strong>Backups are only on the NAS.</strong> A fire, theft or ransomware attack would take both. An off-site copy can be switched on later.</span>
          </div>
        )}
        <div className="sys-tiles">
          {[
            ['Running for', uptime(sys.startedAt)],
            ['Last backup', sys.lastBackupAt ? time(sys.lastBackupAt) : '—'],
            ['NAS free', sys.nasFreeBytes != null ? size(sys.nasFreeBytes) : '—'],
            ['Version', sys.version],
          ].map(([k, v]) => <div key={k} className="sys-tile bc-glass"><span className="lbl">{k}</span><strong>{v}</strong></div>)}
        </div>
        <section className="bc-glass panel--list">
          <div className="panel__head"><div><span className="lbl">Checked every 5 minutes</span><h2 className="h2 h2--sm">Health</h2></div></div>
          {sys.checks.length === 0 && <div className="empty small">No results yet. The first check runs within 5 minutes of the server starting, or press Check now.</div>}
          {sys.checks.map((c) => (
            <div key={c.kind} className="row">
              <span className={`sys-dot ${c.ok ? 'ok' : 'bad'}`} aria-hidden="true" />
              <div className="row__body">
                <div className="row__title">{c.label}</div>
                <div className="row__sub">{c.detail}{!c.ok && c.failingSince ? ` · since ${time(c.failingSince)}` : ''}</div>
              </div>
              <Badge tone={c.ok ? 'approved' : 'urgent'} small>{c.ok ? 'OK' : 'Needs attention'}</Badge>
            </div>
          ))}
        </section>
        <section className="panel bc-glass">
          <div className="panel__head"><div><span className="lbl">Desktop app</span><h2 className="h2 h2--sm">Installers</h2></div>
            {d && <span className="small muted">This computer: app {d.version}</span>}</div>
          {sys.installers.length === 0
            ? <p className="small muted">No installers on the server yet. Build them and copy them to the downloads folder (see the setup guide).</p>
            : <div className="sys-row">{sys.installers.map((i) => (
                <a key={i.platform} className={`bc-btn bc-btn--${i.platform === 'windows' ? 'primary' : 'secondary'} bc-btn--sm`} href={i.url} download>
                  <Icon name="download" size={16} />{i.platform === 'windows' ? 'Windows (.exe)' : 'Mac (.dmg)'} · {i.version}</a>))}</div>}
          <p className="small muted">Server security code (staff compare this when the desktop app first connects):{' '}
            <code className="sys-fp">{sys.certFingerprint ?? 'not set (CERT_ROOT_FILE)'}</code></p>
        </section>
      </>}
    </>
  );
}
