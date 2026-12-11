// HTTPS trust for the studio server.
// Caddy ("tls internal") signs short-lived certificates with its own root certificate. On first
// connect the app downloads that root, shows its fingerprint for the person to compare with the
// System page, and from then on accepts the server only if its certificate chain leads to that root.
// It never turns certificate checks off in general.
import { X509Certificate, createHash } from 'node:crypto';
import type { Certificate } from 'electron';

/** "4F:A2:…" grouped SHA-256 of a certificate (same format the System page shows). */
export function fingerprint(pem: string): string {
  const der = new X509Certificate(pem).raw;
  return createHash('sha256').update(der).digest('hex').toUpperCase().match(/../g)!.join(':');
}

function chainOf(cert: Certificate): X509Certificate[] {
  const out: X509Certificate[] = [];
  let c: Certificate | undefined = cert;
  for (let i = 0; c && i < 10; i++) {
    out.push(new X509Certificate(c.data));
    if (!c.issuerCert || c.issuerCert.fingerprint === c.fingerprint) break;
    c = c.issuerCert;
  }
  return out;
}

function hostMatches(leaf: X509Certificate, host: string): boolean {
  return /^[\d.]+$/.test(host) || host.includes(':') ? leaf.checkIP(host.replace(/^\[|\]$/g, '')) !== undefined : leaf.checkHost(host) !== undefined;
}

/** True when the server's chain is valid now, matches the host name and ends at the pinned root. */
export function chainTrusted(cert: Certificate, host: string, rootPem: string): boolean {
  try {
    const root = new X509Certificate(rootPem);
    const chain = chainOf(cert);
    const now = Date.now();
    for (const c of chain) if (now < Date.parse(c.validFrom) || now > Date.parse(c.validTo)) return false;
    if (!hostMatches(chain[0], host)) return false;
    for (let i = 0; i < chain.length - 1; i++) {
      if (!chain[i].checkIssued(chain[i + 1]) || !chain[i].verify(chain[i + 1].publicKey)) return false;
    }
    const top = chain[chain.length - 1];
    if (top.fingerprint256 === root.fingerprint256) return true;
    return top.checkIssued(root) && top.verify(root.publicKey) && now <= Date.parse(root.validTo);
  } catch {
    return false;
  }
}
