// Desktop app only: a gold bar when a new version of the app is ready.
import { useEffect, useState } from 'react';
import { desktop } from '../lib/desktop';
import { Icon } from './Icon';

export function DesktopUpdate() {
  const [u, setU] = useState<{ version: string; mode: 'restart' | 'download' } | null>(null);
  const [later, setLater] = useState(false);
  useEffect(() => { desktop()?.onUpdate(setU); }, []);
  if (!u || later) return null;
  return (
    <div className="update-bar bc-glass" role="status">
      <Icon name="download" size={18} />
      <span><strong>Cycle 360 {u.version} is ready.</strong>{' '}
        <span className="muted">{u.mode === 'restart' ? 'Restart to finish the update (about 10 seconds).' : 'Download and open the new installer to update.'}</span></span>
      <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" onClick={() => desktop()?.installUpdate()}>{u.mode === 'restart' ? 'Restart now' : 'Download'}</button>
      <button type="button" className="bc-btn bc-btn--ghost bc-btn--sm" onClick={() => setLater(true)}>Later</button>
    </div>
  );
}
