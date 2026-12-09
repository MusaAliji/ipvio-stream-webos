import { afterEach, describe, expect, it, vi } from 'vitest';
import { lunaCall, serviceCall } from './luna';

/** Fake of the bridge webOS injects: answers each call with [reply]. */
function fakeBridge(reply: (uri: string, params: string) => object) {
  const calls: [string, string][] = [];
  class FakeBridge {
    onservicecallback: ((msg: string) => void) | null = null;
    call(uri: string, params: string) {
      calls.push([uri, params]);
      setTimeout(() => this.onservicecallback?.(JSON.stringify(reply(uri, params))));
    }
    cancel() {}
  }
  vi.stubGlobal('PalmServiceBridge', FakeBridge);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('lunaCall', () => {
  it('sends the parameters as JSON and resolves with the response', async () => {
    const calls = fakeBridge(() => ({ returnValue: true, node: 'v12.22.2' }));
    await expect(lunaCall('luna://a.b/c', { x: 1 })).resolves.toEqual({
      returnValue: true,
      node: 'v12.22.2',
    });
    expect(calls).toEqual([['luna://a.b/c', '{"x":1}']]);
  });

  it('rejects with the error text when returnValue is false', async () => {
    fakeBridge(() => ({ returnValue: false, errorCode: -1, errorText: 'Unknown method' }));
    await expect(lunaCall('luna://a.b/c')).rejects.toThrow('Unknown method');
  });

  it('rejects off the TV, where there is no bridge', async () => {
    await expect(lunaCall('luna://a.b/c')).rejects.toThrow('Luna bus not available');
  });
});

describe('serviceCall', () => {
  it('calls a method of the app’s own JS service', async () => {
    const calls = fakeBridge(() => ({ returnValue: true }));
    await serviceCall('ping');
    expect(calls[0]?.[0]).toBe('luna://com.ipvio.stream.webos.service/ping');
  });
});
