// The Cycle 360 desktop app (apps/desktop) adds `window.cycle360Desktop` through its preload script.
// In a normal browser it is undefined and every caller falls back to browser behaviour.
import type { NotificationDTO } from '@cycle360/shared';

export type OpenFolderResult = 'opened' | 'not_set' | 'not_connected' | 'missing';

export interface DesktopBridge {
  platform: 'win32' | 'darwin' | 'linux';
  version: string;
  /** Opens a folder given relative to the NAS root (e.g. "2026/12-Dec/RLD/Hem/10-Flyer") in Explorer / Finder. */
  openFolder(rel: string): Promise<OpenFolderResult>;
  /** Shows and focuses the app window (e.g. after a pop-up click). */
  focus(): void;
  /** Unread count for the tray / dock badge. */
  setUnread(n: number): void;
  /** Opens the desktop app's own settings window (NAS drive, start at login). */
  openSettings(): void;
  /** Called when a new desktop version is ready (Windows: restart; Mac: download the new .dmg). */
  onUpdate(cb: (u: { version: string; mode: 'restart' | 'download' }) => void): void;
  installUpdate(): void;
}

declare global { interface Window { cycle360Desktop?: DesktopBridge } }

export const desktop = (): DesktopBridge | undefined => window.cycle360Desktop;

/** Where a notification leads when clicked (bell row or desktop pop-up). */
export function notificationLink(n: Pick<NotificationDTO, 'jobId' | 'type'>): string | null {
  if (n.jobId) return `/approvals/${n.jobId}`;
  if (n.type.startsWith('report.')) return '/reports';
  if (n.type.startsWith('system.')) return '/system';
  return null;
}

const NAS_MESSAGE: Record<Exclude<OpenFolderResult, 'opened'>, string> = {
  not_set: 'Set where the NAS opens on this computer first (desktop app Settings). Path copied instead.',
  not_connected: 'The NAS is not connected on this computer. Path copied instead.',
  missing: 'This folder is not on the NAS yet. Path copied instead.',
};

/** Desktop app: opens the job folder in Explorer / Finder. Browser (or a problem): copies the path. */
export async function openInNas(rel: string, toast: (msg: string, tone?: 'success' | 'error') => void) {
  const d = desktop();
  const result = d ? await d.openFolder(rel).catch(() => 'not_connected' as const) : null;
  if (result === 'opened') return;
  if (result === 'not_set') d?.openSettings();
  const path = rel.split('/').join(d?.platform === 'win32' || !d ? '\\' : '/');
  try {
    await navigator.clipboard.writeText(path);
    toast(result ? NAS_MESSAGE[result] : 'Folder path copied. Paste it in File Explorer after the NAS share.', result ? 'error' : 'success');
  } catch { toast(path); }
}
