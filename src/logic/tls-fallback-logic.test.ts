import { describe, expect, it } from 'vitest';
import { TlsFallbackLogic } from './tls-fallback-logic';

// Port of Android `TlsFallbackLogicTest.kt` (1.4.8 `f4a0360`): no silent downgrade to http;
// only for hosts the user agreed to.

const { httpsHost, downgrade, decide, agree, preferred } = TlsFallbackLogic;

describe('TlsFallbackLogic', () => {
  it('httpsHost is the lower-case host, only for https', () => {
    expect(httpsHost('https://Provider.Example/get.php?x=1')).toBe('provider.example');
    expect(httpsHost('http://provider.example/')).toBeNull();
    expect(httpsHost('not a url')).toBeNull();
  });

  it('downgrade keeps path and query and drops the default port', () => {
    expect(downgrade('https://p.example:443/a/b?u=1&p=2')).toBe('http://p.example/a/b?u=1&p=2');
    expect(downgrade('https://p.example:8443/x')).toBe('http://p.example:8443/x');
    expect(downgrade('http://p.example/x')).toBeNull();
  });

  it('a matching certificate is used as is', () => {
    expect(decide('https://p.example/', false, new Set())).toBe('USE_AS_IS');
  });

  it('a mismatch without agreement asks and never goes to http', () => {
    expect(decide('https://p.example/', true, new Set())).toBe('ASK_CONSENT');
  });

  it('a mismatch with agreement for this host uses http', () => {
    expect(decide('https://P.example/', true, new Set(['p.example']))).toBe('USE_HTTP');
  });

  it('agreement is per host', () => {
    expect(decide('https://other.example/', true, new Set(['p.example']))).toBe('ASK_CONSENT');
  });

  it('plain http is never asked about', () => {
    expect(decide('http://p.example/', true, new Set())).toBe('USE_AS_IS');
  });

  it('agree adds only https hosts', () => {
    expect(agree(new Set(['a.example']), 'https://B.example/x')).toEqual(
      new Set(['a.example', 'b.example']),
    );
    expect(agree(new Set(['a.example']), 'http://c.example/')).toEqual(new Set(['a.example']));
  });

  it('downgrade keeps odd characters exactly as written', () => {
    // passwords and tokens with % or | and spaces must not be re-encoded or rejected (live streams use such addresses)
    expect(downgrade('https://p.example/live/user/pa%40ss/1.ts?token=a%2Fb|x y')).toBe(
      'http://p.example/live/user/pa%40ss/1.ts?token=a%2Fb|x y',
    );
    expect(httpsHost('https://p.example/a b/c|d')).toBe('p.example');
    expect(downgrade('https://u:pw@p.example:443/x')).toBe('http://u:pw@p.example/x');
    expect(downgrade('https://[::1]:8443/x')).toBe('http://[::1]:8443/x');
  });

  it('preferred goes straight to http only for agreed hosts', () => {
    expect(preferred('https://P.example/live/u/p/1.ts', new Set(['p.example']))).toBe(
      'http://P.example/live/u/p/1.ts',
    );
    expect(preferred('https://other.example/x', new Set(['p.example']))).toBeNull();
    expect(preferred('http://p.example/x', new Set(['p.example']))).toBeNull();
  });
});
