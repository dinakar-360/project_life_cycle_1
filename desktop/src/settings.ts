// Per-computer settings, saved as JSON in the app's user-data folder.
import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Settings {
  /** "https://cycle360.local" (or http://localhost:5173 for development). */
  server?: string;
  /** The server's HTTPS root certificate (PEM), trusted after the person confirmed its fingerprint. */
  rootPem?: string;
  /** Where the studio share (the server's NAS_ROOT) opens on this computer, e.g. "Z:\\Jobs". */
  nasBase?: string;
  startAtLogin: boolean;
}

const file = () => join(app.getPath('userData'), 'settings.json');
let cache: Settings | null = null;

export function getSettings(): Settings {
  if (cache) return cache;
  try {
    cache = existsSync(file()) ? { startAtLogin: true, ...JSON.parse(readFileSync(file(), 'utf8')) } : { startAtLogin: true };
  } catch {
    cache = { startAtLogin: true };
  }
  return cache!;
}

export function saveSettings(patch: Partial<Settings>): Settings {
  cache = { ...getSettings(), ...patch };
  writeFileSync(file(), JSON.stringify(cache, null, 2));
  return cache;
}
