import { describe, expect, it } from 'vitest';
import { HostFailoverLogic } from './host-failover-logic';

// Port of Android `HostFailoverLogicTest.kt` (1.4.8 `f4a0360`).

const { normalize, baseIndex, candidates, group, pickGroup } = HostFailoverLogic;
const g = ['http://main.tld:8080', 'http://backup1.tld:8080', 'http://backup2.tld'];

describe('HostFailoverLogic', () => {
  it('normalize adds the scheme and strips the slash', () => {
    expect(normalize(' b.tld:8080/ ')).toBe('http://b.tld:8080');
    expect(normalize('https://b.tld')).toBe('https://b.tld');
    expect(normalize('')).toBeNull();
    expect(normalize('   ')).toBeNull();
    expect(normalize('http://b tld')).toBeNull();
  });

  it('baseIndex matches whole addresses only', () => {
    expect(baseIndex('http://main.tld:8080/live/u/p/1.ts', g)).toBe(0);
    expect(baseIndex('http://BACKUP2.tld/player_api.php?x=1', g)).toBe(2);
    // "main.tld:80801" is a different server
    expect(baseIndex('http://main.tld:80801/live/1.ts', g)).toBe(-1);
    expect(baseIndex('http://other.tld/live/1.ts', g)).toBe(-1);
  });

  it('candidates start on the active server', () => {
    const u = 'http://main.tld:8080/live/u/p/1.ts';
    expect(candidates(u, g, 0)).toEqual([
      'http://main.tld:8080/live/u/p/1.ts',
      'http://backup1.tld:8080/live/u/p/1.ts',
      'http://backup2.tld/live/u/p/1.ts',
    ]);
    expect(candidates(u, g, 2)).toEqual([
      'http://backup2.tld/live/u/p/1.ts',
      'http://main.tld:8080/live/u/p/1.ts',
      'http://backup1.tld:8080/live/u/p/1.ts',
    ]);
    // An address on a backup server (e.g. from a playlist loaded through it) belongs to the same group
    expect(candidates('http://backup1.tld:8080/movie/1.mp4', g, 0)[0]).toBe(
      'http://main.tld:8080/movie/1.mp4',
    );
    // Index out of range (backup server removed) is clamped
    expect(candidates('http://main.tld:8080/x', g, 9)[0]).toBe('http://backup2.tld/x');
  });

  it('candidates without a group are only the url', () => {
    expect(candidates('http://other.tld/x', g, 0)).toEqual(['http://other.tld/x']);
    expect(candidates('http://main.tld:8080/x', ['http://main.tld:8080'], 0)).toEqual([
      'http://main.tld:8080/x',
    ]);
  });

  it('group keeps any number, without empty entries or duplicates', () => {
    expect(
      group('http://main.tld:8080/', [
        'b1.tld',
        '',
        'http://MAIN.tld:8080',
        'b2.tld',
        'b1.tld',
        'b3.tld',
        'b4.tld',
        'broken address',
      ]),
    ).toEqual([
      'http://main.tld:8080',
      'http://b1.tld',
      'http://b2.tld',
      'http://b3.tld',
      'http://b4.tld',
    ]);
    expect(group('http://main.tld:8080', ['', ' '])).toEqual(['http://main.tld:8080']);
  });

  // ---- pickGroup: credentials of one playlist must only go to servers entered for that playlist

  const providerA = ['http://a.tld:8080', 'http://a-backup.tld'];
  const providerB = ['http://b.tld']; // playlist without backups

  it('pickGroup: the main server of a playlist without backups gets no failover', () => {
    // b.tld was entered by mistake as a backup of provider A as well
    const groups = [[...providerA, 'http://b.tld'], providerB];
    expect(pickGroup('http://b.tld/player_api.php?username=bob&password=x', groups)).toBeNull();
  });

  it('pickGroup prefers the playlist whose main server matches', () => {
    const bWithBackup = ['http://b.tld', 'http://b2.tld'];
    const groups = [[...providerA, 'http://b.tld'], bWithBackup];
    expect(pickGroup('http://b.tld/live/bob/x/1.ts', groups)).toEqual(bWithBackup);
    expect(pickGroup('http://a.tld:8080/live/al/y/1.ts', groups)).toEqual([
      ...providerA,
      'http://b.tld',
    ]);
  });

  it('pickGroup: a backup address belongs to its group', () => {
    expect(pickGroup('http://a-backup.tld/live/al/y/1.ts', [providerA, providerB])).toEqual(
      providerA,
    );
  });

  it('pickGroup: a backup address shared by different providers is ambiguous', () => {
    const c = ['http://c.tld', 'http://a-backup.tld'];
    expect(pickGroup('http://a-backup.tld/live/u/p/1.ts', [providerA, c])).toBeNull();
  });

  it('pickGroup: the same provider twice is not ambiguous', () => {
    // two accounts on the same main server, both with the same backup
    const second = ['http://a.tld:8080', 'http://a-backup.tld'];
    expect(pickGroup('http://a-backup.tld/x', [providerA, second])).toEqual(providerA);
  });

  it('pickGroup: an unknown host gets no failover', () => {
    expect(pickGroup('http://other.tld/x', [providerA, providerB])).toBeNull();
  });
});
