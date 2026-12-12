/**
 * Decision rules for a provider host whose HTTPS certificate does not match its address
 * (Android `TlsFallbackLogic.kt`, issue 69). No silent downgrade: plain http is used only
 * for a host the user has agreed to.
 */

/**
 * USE_AS_IS: not an https address, or the certificate matches: connect as requested.
 * USE_HTTP: mismatch and the user agreed for this host: same address over http.
 * ASK_CONSENT: mismatch and no agreement yet: ask the user, do not connect over http.
 */
export type TlsDecision = 'USE_AS_IS' | 'USE_HTTP' | 'ASK_CONSENT';

/** Authority ("user:pw@host:port") and the rest ("/path?query#fragment") of an https address; null for anything else. */
function split(url: string): [string, string] | null {
  const t = url.trim();
  if (t.slice(0, 8).toLowerCase() !== 'https://') return null;
  const after = t.slice(8);
  const end = after.search(/[/?#]/);
  if (end === 0) return null;
  return end < 0 ? [after, ''] : [after.slice(0, end), after.slice(end)];
}

// Kotlin `toIntOrNull`, -1 when absent or not a number.
const portOf = (s: string) => (/^[+-]?\d+$/.test(s) ? Number(s) : -1);

/** [host, port or -1] of an authority; user info is dropped. IPv6 hosts keep their brackets. */
function hostPort(authority: string): [string, number] {
  const hp = authority.slice(authority.lastIndexOf('@') + 1);
  if (hp.startsWith('[')) {
    const close = hp.indexOf(']');
    if (close < 0) return [hp, -1];
    const rest = hp.slice(close + 1);
    return [hp.slice(0, close + 1), portOf(rest.startsWith(':') ? rest.slice(1) : rest)];
  }
  const colon = hp.indexOf(':');
  return colon < 0 ? [hp, -1] : [hp.slice(0, colon), portOf(hp.slice(colon + 1))];
}

export const TlsFallbackLogic = {
  /** Lower-case host of an https address, null for anything else. */
  httpsHost(url: string): string | null {
    const parts = split(url);
    if (!parts) return null;
    return hostPort(parts[0])[0].toLowerCase() || null;
  },

  /**
   * https address -> same address over http. Null if [url] is not an https address.
   * Everything after the host stays exactly as written (no re-encoding). The default
   * port 443 is dropped, a special port stays.
   */
  downgrade(url: string): string | null {
    const parts = split(url);
    if (!parts) return null;
    const [auth, rest] = parts;
    const at = auth.lastIndexOf('@');
    const userInfo = at < 0 ? '' : auth.slice(0, at + 1);
    const [host, port] = hostPort(auth);
    const portPart = port === -1 || port === 443 ? '' : `:${port}`;
    return `http://${userInfo}${host}${portPart}${rest}`;
  },

  /** The http address to use right away for an agreed host, so no failing https attempt comes first. null = keep [url]. */
  preferred(url: string, agreed: ReadonlySet<string>): string | null {
    const host = TlsFallbackLogic.httpsHost(url);
    return host !== null && agreed.has(host) ? TlsFallbackLogic.downgrade(url) : null;
  },

  /** [mismatch] = the certificate does not match the host name; [agreed] = lower-case hosts the user agreed to. */
  decide(url: string, mismatch: boolean, agreed: ReadonlySet<string>): TlsDecision {
    const host = TlsFallbackLogic.httpsHost(url);
    if (host === null || !mismatch) return 'USE_AS_IS';
    return agreed.has(host) ? 'USE_HTTP' : 'ASK_CONSENT';
  },

  /** Agreed hosts plus the host of [url]. Unchanged if [url] is not https. */
  agree(agreed: ReadonlySet<string>, url: string): Set<string> {
    const host = TlsFallbackLogic.httpsHost(url);
    return host === null ? new Set(agreed) : new Set([...agreed, host]);
  },
};

// Node 16+ "does not match", Node 0.12 (webOS 4) "doesn't match".
const MISMATCH = /Hostname\/IP do(?:es not|esn't) match certificate's altnames/;

/** Is the error "certificate does not match the host name"? (Node's text through the JS service) */
export function isHostMismatch(e: unknown): boolean {
  return e instanceof Error && MISMATCH.test(e.message);
}
